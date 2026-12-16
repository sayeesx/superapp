import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { assertValidBookingTransition } from '@sutra/contracts';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';

const prisma = new PrismaClient();
const redisUrl = process.env['REDIS_URL'] || 'redis://localhost:6382';
const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });

const QUEUE_NAME = 'sutra-outbox-events';
const DLQ_NAME = 'sutra-outbox-dlq';

const outboxQueue = new Queue(QUEUE_NAME, { connection });
const dlqQueue = new Queue(DLQ_NAME, { connection });

async function pollOutboxToQueue() {
  const pending = await prisma.outboxEvent.findMany({
    where: {
      status: 'PENDING',
      availableAt: { lte: new Date() },
    },
    orderBy: { createdAt: 'asc' },
    take: 25,
  });

  for (const evt of pending) {
    await outboxQueue.add(
      evt.eventType,
      { outboxId: evt.id, eventType: evt.eventType, payload: evt.payloadJson },
      {
        jobId: evt.id,
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 100,
      },
    );
  }
}

const worker = new Worker(
  QUEUE_NAME,
  async (job) => {
    const { outboxId, eventType, payload } = job.data as {
      outboxId: string;
      eventType: string;
      payload: Record<string, unknown>;
    };

    if (eventType === 'PROCESS_SANDBOX_REFUND' && payload['refundId']) {
      const refundId = String(payload['refundId']);
      const refund = await prisma.refund.findUnique({
        where: { id: refundId },
        include: { booking: true },
      });
      if (refund && refund.status !== 'COMPLETED') {
        await prisma.$transaction(async (tx) => {
          await tx.refund.update({
            where: { id: refund.id },
            data: { status: 'COMPLETED' },
          });
          await tx.payment.update({
            where: { id: refund.paymentId },
            data: { status: 'REFUNDED' },
          });
          if (refund.booking.status === 'REFUND_PENDING') {
            assertValidBookingTransition('REFUND_PENDING', 'REFUNDED');
            await tx.booking.update({
              where: { id: refund.bookingId },
              data: { status: 'REFUNDED' },
            });
            await tx.bookingEvent.create({
              data: {
                bookingId: refund.bookingId,
                eventType: 'REFUND_SETTLED_BY_WORKER',
                fromStatus: 'REFUND_PENDING',
                toStatus: 'REFUNDED',
                actorType: 'WORKER',
                source: 'BULLMQ_WORKER',
                correlationId: outboxId,
                metadataRedactedJson: { refundId: refund.id, amountMinor: refund.amountMinor },
              },
            });
            await tx.notification.create({
              data: {
                userId: refund.booking.userId,
                channel: 'IN_APP',
                templateCode: 'REFUND_COMPLETED',
                title: `Refund settled for ${refund.booking.clientReference}`,
                body: `₹${(refund.amountMinor / 100).toFixed(2)} sandbox refund completed to original payment instrument.`,
                status: 'SENT',
                sentAt: new Date(),
              },
            });
          }
        });
      }
    }

    await prisma.outboxEvent.update({
      where: { id: outboxId },
      data: { status: 'PROCESSED', processedAt: new Date(), attempts: { increment: 1 } },
    });
  },
  { connection },
);

worker.on('failed', async (job, err) => {
  console.error(`[Worker] Job ${job?.id} failed:`, err.message);
  if (job && job.attemptsMade >= (job.opts.attempts || 3)) {
    const outboxId = (job.data as { outboxId?: string })?.outboxId;
    if (outboxId) {
      await prisma.outboxEvent.update({
        where: { id: outboxId },
        data: { status: 'FAILED', attempts: job.attemptsMade },
      });
    }
    await dlqQueue.add('dead-letter', { originalJobId: job.id, data: job.data, error: err.message });
  }
});

async function start() {
  console.log(`Sutra Background Worker started (Redis: ${redisUrl})`);
  await pollOutboxToQueue();
  setInterval(() => {
    pollOutboxToQueue().catch((e) => console.error('[Worker] Outbox poll error:', e.message));
  }, 5000);
}

start().catch((err) => {
  console.error('[Worker] Fatal startup error:', err);
  process.exit(1);
});

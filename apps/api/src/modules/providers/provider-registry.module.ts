import { Global, Injectable, Module } from '@nestjs/common';
import {
  ComparisonEngine,
  createDefaultProviderAdapters,
  type ProviderAdapter,
} from '@sutra/provider-sdk';

@Injectable()
export class ProviderRegistryService {
  private readonly adapters: ProviderAdapter[];
  private readonly adapterMap: Map<string, ProviderAdapter>;
  public readonly comparisonEngine = new ComparisonEngine();

  constructor() {
    this.adapters = createDefaultProviderAdapters();
    this.adapterMap = new Map(this.adapters.map((a) => [a.descriptor.code, a]));
  }

  getAllAdapters(): readonly ProviderAdapter[] {
    return this.adapters;
  }

  getAdapter(code: string): ProviderAdapter | undefined {
    return this.adapterMap.get(code);
  }
}

@Global()
@Module({
  providers: [ProviderRegistryService],
  exports: [ProviderRegistryService],
})
export class ProviderRegistryModule {}

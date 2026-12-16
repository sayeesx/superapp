# Design System Direction

## Brand
Create a distinctive independent brand. Do not imitate Careem, Uber, Swiggy or DoorDash logos, exact layouts, proprietary illustrations or trade dress. Use them as quality references only.

## Visual direction
Premium, warm, confident, highly legible. Avoid generic admin-dashboard aesthetics and excessive gradients. Use a restrained neutral base, one recognisable primary brand colour, and semantic status colours.

## Typography
- Use a high-quality variable sans family with Indian-script coverage where needed.
- Suggested: Inter for Latin UI; test Noto Sans / Noto Sans Devanagari / Noto Sans Malayalam for regional scripts.
- Define type tokens: display, heading, title, body, label, caption.
- Use tabular numerals for prices, fares and times.
- Avoid tiny labels and low-contrast grey text.

## Layout
- Mobile-first, thumb-friendly.
- 8-point spacing scale.
- Consistent corner radius scale.
- Clear hierarchy: search, primary actions, categories, contextual content.
- Use large image cards only where imagery adds decision value.
- Keep booking price and primary action visually clear.

## Components
Buttons, icon buttons, search field, location selector, category tile, provider card, quote card, fare breakdown, filter chips, date/time picker, passenger selector, booking status, ticket card, empty state, skeleton, error state, confirmation sheet, bottom navigation, toast, modal, accessible form field.

## Motion
- Use motion to communicate state, hierarchy and continuity.
- Short transitions for taps and state changes; longer only for navigation or meaningful reveal.
- Support reduced-motion preference.
- Avoid decorative motion that delays booking.
- Never animate price changes in a way that obscures the actual value.

## Accessibility
- WCAG 2.2 AA target for web.
- Dynamic type and screen reader labels on mobile.
- Touch targets ideally 44–48 logical pixels.
- Keyboard focus visible.
- Colour never the only status indicator.
- Localise content and validate line wrapping in Malayalam, Hindi and English.

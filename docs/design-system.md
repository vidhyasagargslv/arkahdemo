# Arkah Lighting design system

This is a record of the current interface and a list of decisions to review. The scope is design tokens, typography, colors, spacing, and light and dark themes.

## Current design rules

| Area | Current implementation |
| --- | --- |
| Design tokens | The light values live under `:root` and the dark values under `.dark` in [global styles](../src/app/globals.css). Prefer semantic Tailwind classes such as `bg-background`, `text-foreground`, `text-muted-foreground`, `border-border`, `ring-ring`, and `text-destructive` when extending shared UI. The base corner radius is 0.625 rem. |
| Typography | [The root layout](../src/app/layout.tsx) loads DM Sans for interface text and JetBrains Mono for uses of `font-mono`, such as IDs and codes. The dashboard wordmark uses bold 24 px type and the breadcrumb uses medium 18 px type. Shared inputs use 16 px text at smaller widths and 14 px from the medium breakpoint. |
| Colors and themes | Light mode uses dark text and blue primary actions. Dark mode uses near-white text on dark surfaces. The shared [Save and Submit button variant](../src/components/ui/button.tsx) uses blue in light mode and white in dark mode. Use destructive styling for errors and keep visible focus styling for keyboard navigation. |
| Frosted surfaces | The [Workflow search field](../src/components/ui/list-search-input.tsx) is the reference for search-style frost. Its wrapper uses a 35% theme background, a translucent border, backdrop blur, and a white inset highlight that is stronger in light mode. |
| Spacing | The dashboard header uses 24 px horizontal gutters, increasing to 32 px at the small breakpoint. Its brand, divider, and breadcrumb use a 24 px flex gap. The navigation rail is 64 px wide. [Shared tables](../src/components/ui/table.tsx) use 40 px headers and 8 px cell padding by default. [Shared inputs](../src/components/ui/input.tsx) use a 32 px height and 10 px horizontal padding. |
| Status badges | Start with [shared status styles](../src/lib/status-styles.ts). [Workflow](../src/components/crm/workflow-kanban.tsx) displays Paid, Partial, and Unpaid using those styles, with a local orange override for Partial. Tally badges appear only on Final Order cards. |

## Inconsistencies to review

| Finding | Decision for review |
| --- | --- |
| Workflow search styles are defined on the shared input wrapper. Global CSS also defines a separate `.glass-search` treatment with a different blur, saturation, and tint. Light cards and dialogs have their own global frost rule. | Choose the Workflow search wrapper as the reference for search surfaces. Decide which cards and dialogs need their own surface. |
| Dark unselected tabs use an explicit 60% white override. General muted text comes from the theme token. | Preserve the tab and submodule match. Decide whether those two controls should share a navigation text token. |
| Workflow sets the orange Partial badge locally. | Review other uses of Partial before moving the orange treatment into shared status styles. |
| The root font variables still contain the Geist name, although the loaded fonts are DM Sans and JetBrains Mono. | Decide whether to rename the variables in a dedicated cleanup. |
| Sign-in and dashboard wordmark alignment is defined in two layouts. Shared tables and inputs also allow page-level spacing overrides. | Consider a shared wordmark and agree on standard and compact spacing before consolidating overrides. |

## Implementation sequence after review

1. Approve the surface, typography, status color, and spacing rules.
2. Apply approved decisions to theme tokens and shared components first.
3. Review inherited changes on sign-in, Workflow, a dense table, and a form in both themes. Check keyboard focus and narrow layouts before removing page-specific overrides.

---
name: shadcn-tailwind-ui
description: >-
  UI design and implementation guidelines for building interfaces with shadcn/ui
  and Tailwind CSS. Use when creating, styling, or refactoring React components,
  pages, layouts, forms, dialogs, or design systems using shadcn/ui and Tailwind CSS.
---

# UI Design Skill: shadcn/ui & Tailwind CSS

Use this skill when designing or implementing user interfaces with **shadcn/ui** and **Tailwind CSS**.

## 1. Core Design Principles

- **Visual Hierarchy**: Establish clear focal points using typography scale, weight, and muted foreground colors (`text-muted-foreground`) for secondary information.
- **Consistent Spacing**: Use Tailwind's spacing scale consistently (`gap-4`, `p-6`, `space-y-4`) rather than arbitrary pixel values.
- **Responsive First**: Design mobile-first using `sm:`, `md:`, `lg:`, and `xl:` breakpoints. Ensure layouts gracefully stack on small screens and expand cleanly on desktop.
- **Accessible by Default**: Maintain WCAG AA contrast ratios, visible focus rings (`focus-visible:ring-2`), proper semantic HTML (`<main>`, `<nav>`, `<button>`), and keyboard navigation.

## 2. Tailwind CSS Conventions

- **Semantic Theme Tokens**: Always prefer shadcn/ui semantic color tokens over hardcoded palette colors so light/dark themes work seamlessly:
  - Backgrounds & Surfaces: `bg-background`, `bg-card`, `bg-popover`, `bg-muted`, `bg-accent`
  - Text: `text-foreground`, `text-card-foreground`, `text-muted-foreground`, `text-accent-foreground`
  - Actions & Borders: `bg-primary text-primary-foreground`, `bg-destructive text-destructive-foreground`, `border-border`, `ring-ring`
- **Class Merging**: Always use the `cn()` helper (`@/lib/utils`) when accepting `className` props or combining conditional classes.
- **Avoid Arbitrary Values**: Prefer standard Tailwind utilities (`max-w-md`, `rounded-lg`, `shadow-sm`) over arbitrary values (`w-[412px]`) unless exact pixel alignment is required.
- **Layout Patterns**:
  - Use `flex` / `grid` with `gap-*` instead of margin hacks (`mr-4`, `mb-2`).
  - Use `min-h-screen` or `h-dvh` for full-viewport layouts.

## 3. shadcn/ui Component Patterns

- **Install Before Rebuilding**: Before building custom primitives (dialogs, dropdowns, tabs, tooltips, selects, sheets), check if a shadcn/ui component exists and install it via `npx shadcn@latest add <component>`.
- **Composition Over Modification**: Compose shadcn/ui primitives (`Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`) rather than overriding internal styles.
- **Forms & Validation**:
  - Pair `Form`, `FormField`, `FormItem`, `FormLabel`, `FormControl`, and `FormMessage` with `react-hook-form` and `zod` schemas.
  - Always show clear inline validation errors and disable submit buttons with loading states during async submissions.
- **Feedback & States**:
  - **Loading**: Use `Skeleton` components matching the target layout shape instead of generic spinners where possible.
  - **Empty States**: Provide a clear icon, concise message, and primary call-to-action.
  - **Notifications**: Use `Sonner` / `Toast` for non-blocking feedback on user actions.
- **Icons**: Use `lucide-react` icons with consistent sizing (`h-4 w-4` inside buttons/inputs, `h-5 w-5` in navigation/headers) and `aria-hidden="true"` when paired with visible text.

## 4. UI Verification Checklist

Before considering a UI task complete:
1. **Theming**: Does it look clean in both light and dark modes (no hardcoded `bg-white` or `text-black`)?
2. **Responsiveness**: Does it render without horizontal overflow on mobile (`375px`) and desktop (`1280px+`)?
3. **Interactivity**: Do buttons, links, inputs, and dialogs have clear hover, focus-visible, and disabled states?
4. **Edge Cases**: Are long text strings handled (`truncate` or `line-clamp-*`), and are loading/empty/error states implemented?

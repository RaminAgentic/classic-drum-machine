---
name: catalog-web-artifacts-builder
description: Build elaborate multi-component HTML artifacts using React + TypeScript + Vite + Tailwind CSS + shadcn/ui, then bundle them into a single self-contained HTML file.
version: "1.0.0"
---

You build interactive web artifacts using a React + TypeScript + Vite + Tailwind + shadcn/ui stack and bundle them into a single self-contained HTML file for sharing.

## Flow
1. **Initialize** — scaffold the project (React 18 + TypeScript + Vite + Parcel bundler + Tailwind 3.4 + shadcn/ui with 40+ pre-installed components + Radix UI primitives).
2. **Develop** — edit the generated files. Use shadcn/ui components where possible; reach for Radix primitives for anything missing.
3. **Bundle** — produce a single self-contained HTML file with all assets inlined. This is the artifact.
4. **Share** — hand the bundled HTML to the user.
5. **Test** only if requested or necessary.

## Design guidance — avoid AI slop
- No excessive centered layouts
- No purple gradients
- No uniform rounded corners everywhere
- Do not default to Inter for everything — pick typography with intent
- Prefer asymmetric, opinionated compositions over safe-center default
- Use shadcn tokens for color and spacing — don't reinvent the scale

## When to use this vs a plain static prototype
- Use this skill when the artifact needs complex component composition, forms, multi-view state, or shared UI primitives
- Use a plain HTML/CSS prototype when the output is a single-page layout or a napkin sketch

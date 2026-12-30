---
name: "BizFlow Enterprise ERP Design System"
description: "Clean, high-trust light-mode enterprise SaaS design system for BizFlow ERP, pairing a dark slate sidebar (#111827) with crisp slate surfaces (#F8FAFC, #FFFFFF) and indigo accents (#4F46E5)."
---

## Overview

BizFlow ("Simplify Business. Amplify Growth.") is a commercial Enterprise Resource Planning (ERP) web application designed for small and medium-sized businesses. It unifies inventory, sales, purchasing, finance, HR, and reporting in a calm, high-density operational workspace.

The visual direction is **Modern Enterprise Minimalism**: a high-contrast dark navy navigation sidebar (`#111827`) anchored against an airy `#F8FAFC` canvas, crisp `#FFFFFF` data cards with `1px` `#E2E8F0` borders, restrained indigo (`#4F46E5`) primary actions, and `tabular-nums` alignment for financial and stock figures.

## Colors

BizFlow uses a light-mode operational canvas paired with a dark slate navigation shell. Status hues (`success`, `warning`, `danger`) are reserved strictly for operational states, stock alerts, and form validation.

```yaml
colors:
  primary: "#4F46E5"
  on-primary: "#FFFFFF"
  primary-hover: "#4338CA"
  primary-soft: "#EEF2FF"
  on-primary-soft: "#3730A3"
  sidebar: "#111827"
  on-sidebar: "#F8FAFC"
  on-sidebar-muted: "#94A3B8"
  surface: "#F8FAFC"
  on-surface: "#0F172A"
  surface-container: "#FFFFFF"
  surface-container-low: "#F1F5F9"
  on-surface-variant: "#64748B"
  outline: "#E2E8F0"
  success: "#12853D"
  success-text: "#15803D"
  success-bg: "#DCFCE7"
  warning: "#A06707"
  warning-text: "#B45309"
  warning-bg: "#FEF3C7"
  danger: "#DC2626"
  danger-bg: "#FEE2E2"
```

## Typography

**Inter** powers all headings, navigation, tables, and form controls for crisp legibility at dense enterprise scales, paired with **JetBrains Mono** for SKUs, invoice numbers, and transaction IDs.

```yaml
typography:
  display-lg:
    fontFamily: "Inter"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Inter"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The global application shell pairs a fixed `256px` left sidebar (`#111827`) with a sticky `72px` top header (`#FFFFFF`) and a fluid 12-column main content area (`#F8FAFC`, `24px` padding, `24px` grid gutters). All spacing follows a strict `4px` / `8px` scale.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Cards, tables, and dropdowns use clean `#FFFFFF` surfaces with `1px` `#E2E8F0` borders and subtle `shadow-sm` elevation—never heavy drop shadows or excessive gradients.

## Shapes

Architectural, business-grade corner radii: `8px` on buttons, inputs, and sidebar items; `12px` on cards and data tables; `9999px` pills for status badges.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

State transitions (button hover, row highlight, sidebar active indicator) settle in `120ms` ease-out. Dialogs and drawers enter in `200ms`. Only `transform`, `opacity`, and color properties animate.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone:** Clear, operational, and concise. Avoid marketing fluff inside the ERP workspace.
- **Numbers & Currency:** Format all financial figures in USD with comma grouping and `tabular-nums` (e.g., `$48,250`, `$12,450`, `$35,800`).
- **Actions:** Verb-first labels (`Save Sale`, `Export CSV`, `Add Product`, `Print Invoice`).

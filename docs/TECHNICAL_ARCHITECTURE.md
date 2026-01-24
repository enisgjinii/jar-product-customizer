# PackTHC Technical Architecture

This document provides a technical overview of the PackTHC 3D Customizer application, intended for developers, DevOps engineers, and system architects.

> **Note:** For visual diagrams and charts, please refer to [SYSTEM_DIAGRAMS.md](./SYSTEM_DIAGRAMS.md).

## 1. System Overview

The application is a **Client-Side Heavy** Next.js application that leverages WebGL (via Three.js) to render 3D Product Mockups directly in the user's browser. It connects to server-side routes for AI operations and potential e-commerce integrations.

### Core Responsibilities

- **Client (Browser):** Handles UI state, 3D rendering loop, user interaction events, and local media generation (images/videos).
- **Server (Next.js):** Handles initial page serving (SSR), API routes for AI integrations, and static asset delivery.

---

## 2. Component Architecture

The application checks into a modular structure where the 3D Scene is a child of the interactive UI Shell.

- **Page:** The root container.
- **MockupLayout:** Handles the responsive shell (Sidebar, Mobile Nav).
- **ProductCustomizer:** The "Brain" component. Holds all state for the current design session.
- **Scene:** The 3D container (Canvas).
- **ThemeBackground:** Helper to manage environment backgrounds (Gradient/Image).

---

## 3. Data Flow & State Management

State is primarily managed locally within the `ProductCustomizer` component using React `useState` and `useEffect`.

- **State Propagation:** Settings (Color, Roughness, etc.) are passed as props down to the Three.js meshes.
- **Event Handling:** UI controls update state; `useEffect` hooks trigger material updates on the 3D objects.
- **Export System:** The video export bypasses React state and directly accesses the Canvas DOM element to capture the media stream.

---

## 4. User Journey Flow

The user flow is linear but flexible:

1.  **Landing:** Selection of product type.
2.  **Design Mode:** The main interactive loop (Color -> Material -> Label -> Background).
3.  **Export:** Generating the final output artifact (Image/Video).

---

## 5. Deployment & Infrastructure

The application uses a modern Serverless architecture on Vercel.

- **Build:** Next.js build pipeline optimization.
- **Content Delivery:** Assets served via Global CDN/Edge Network.
- **Backend:** Serverless functions handle dynamic API requests.

## Key Technology Stack

- **Framework:** Next.js 14 (App Router)
- **3D Engine:** React Three Fiber (Three.js wrapper)
- **Styling:** TailwindCSS + Shadcn/ui
- **Language:** TypeScript
- **Package Manager:** pnpm

---

_PackTHC Technical Documentation - v1.1 - Text Only_

# PackTHC System Charts & Diagrams

This document contains the visual architectural diagrams for the PackTHC application.

## 1. System Context Diagram

High-level overview of how the user interacts with the system components.

```mermaid
graph TB
    User[End User]

    subgraph "PackTHC Client (Browser)"
        UI[React UI Shell]
        WebGL[Three.js Canvas]
        Logic[Customization Logic]
    end

    subgraph "PackTHC Server (Next.js)"
        API[API Routes]
        AIService[AI Generation Service]
    end

    External[External APIs]

    User -->|Interacts| UI
    UI <-->|State Updates| Logic
    Logic -->|Render Props| WebGL
    WebGL -->|Visual Feedback| User

    API -->|Prompt| AIService
    UI -->|Request BG| API
    UI -->|Checkout| External
```

---

## 2. Component Architecture

React component hierarchy showing the relationship between UI and 3D Scene.

```mermaid
classDiagram
    class Page {
        +Layout
    }
    class MockupLayout {
        +SidebarNavigation
        +MobileBottomNav
        +ProductCustomizer
    }
    class ProductCustomizer {
        -customizationState
        -handleExport()
        +Canvas
        +ThemeBackground
        +Controls
    }
    class Scene {
        +Environment
        +Model (GLTF)
        +MaterialLogic
    }

    Page --> MockupLayout
    MockupLayout --> ProductCustomizer
    ProductCustomizer --> Scene
    ProductCustomizer --> ThemeBackground
    Scene --> Model
```

---

## 3. Data Flow Diagram

Illustration of state propagation and the video export process.

```mermaid
sequenceDiagram
    participant User
    participant UI as Control Panel
    participant State as React State
    participant 3D as Three.js Scene
    participant Export as Export System

    User->>UI: Selects "Blue Gloss"
    UI->>State: customization.color = "Blue"
    State->>3D: Message: Update Material
    3D->>3D: material.color.set("Blue")
    3D->>User: Renders Blue Jar

    User->>UI: Clicks "Export Video"
    UI->>Export: Trigger handleExportVideo()
    Export->>3D: canvas.captureStream()
    3D->>Export: Stream Data
    Export->>User: Download .webm file
```

---

## 4. User Journey Flow

Standard user session flow from landing to export.

```mermaid
stateDiagram-v2
    [*] --> Landing
    Landing --> SelectModel: User chooses Jar Type
    SelectModel --> DesignMode: Load 3D Viewer

    state DesignMode {
        [*] --> EditColor
        EditColor --> EditMaterial
        EditMaterial --> EditLabel
        EditLabel --> UploadLogo
        UploadLogo --> Review
    }

    DesignMode --> Export: Finished
    Export --> DownloadImage
    Export --> DownloadVideo
    Export --> Checkout

    DownloadImage --> [*]
    DownloadVideo --> [*]
```

---

## 5. Deployment Infrastructure

Serverless architecture on Vercel including build pipeline and Edge functions.

```mermaid
graph LR
    Dev[Developer] -->|Push Code| GitHub
    GitHub -->|Webhook| Vercel[Vercel Cloud]

    subgraph "Build Pipeline"
        Build[Next.js Build]
        Lint[ESLint / Typescript]
        Optimize[Asset Optimization]
    end

    Vercel --> Build
    Build -->|Deploy| Edge[Edge Network]

    Edge -->|Serve Static| CDN[Global CDN]
    Edge -->|Serve Functions| Lambda[Serverless Functions]

    Client[User Browser] -->|Request| CDN
    Client -->|API Call| Lambda
```

---

## 6. Shopify Integration Flow

Advanced sequence diagram for the creation of Draft Orders via the internal API.

```mermaid
sequenceDiagram
    participant User as End User
    participant App as Client Application
    participant API as /api/checkout Route
    participant Shopify as Shopify Admin API
    participant Checkout as Shopify Checkout

    User->>App: Click "Checkout"
    App->>App: Collect customization Data
    App->>API: POST /api/checkout { properties, variants }

    Note over API: Securely attach API Token

    API->>Shopify: POST /draft_orders (properties, line_items)
    Shopify-->>API: 201 Created { invoice_url }

    API-->>App: Return { invoice_url }
    App->>Checkout: Redirect(invoice_url)

    Checkout-->>User: Display Checkout Page with Custom Items
```

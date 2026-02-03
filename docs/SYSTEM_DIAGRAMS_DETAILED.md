# PackTHC 3D Configurator - System Diagrams

## Visual Architecture & Flow Diagrams

---

## 📊 Diagram 1: Complete System Architecture

```mermaid
graph TB
    Customer["👤 Customer's Device<br/>(Computer, Tablet, Phone)"]
    Browser["🌐 Web Browser<br/>(Chrome, Safari, Firefox)"]
    PackTHC["🏪 PackTHC.com<br/>(Shopify Store)"]
    Product["📦 Product Page<br/>60 DRAM VIAL<br/>$31.95"]
    ConfigBtn["🎨 Configure Button"]
    Configurator["🎮 3D Configurator<br/>(Embedded iFrame)"]
    Sidebar["📋 Sidebar<br/>🎨 Color • 📦 Material<br/>✨ Finish • 📋 Models"]
    Preview["🏺 3D Preview<br/>Rotate & Zoom"]
    AddCart["🛒 Add to Cart"]
    Cart["🛍️ Shopping Cart<br/>Custom Preview<br/>Customized Badge"]
    Shopify["☁️ Shopify Servers<br/>Products • Orders<br/>Payments • Accounts"]
    Vercel["☁️ Vercel Servers<br/>3D Engine • Models<br/>Preview API"]

    Customer --> Browser
    Browser --> PackTHC
    PackTHC --> Product
    Product --> ConfigBtn
    ConfigBtn --> Configurator
    Configurator --> Sidebar
    Configurator --> Preview
    Configurator --> AddCart
    AddCart --> Cart
    ConfigBtn -.->|Internet| Shopify
    Cart -.->|Internet| Shopify
    Configurator -.->|Internet| Vercel
```

---

## 📊 Diagram 2: Customer Journey Flow

```mermaid
graph TD
    Start["START<br/>Customer Visits Website"]
    Browse["Browses Products<br/>on PackTHC.com"]
    Find["Finds a Product<br/>They Want"]
    Decide{"Does customer want to<br/>customize?"}
    NoCustom["Adds standard product<br/>to cart normally"]
    YesCustom["Clicks Configure<br/>This Product"]
    Open["3D Configurator Opens<br/>Full-Screen"]
    Options["CUSTOMIZATION OPTIONS<br/>🎨 Pick Colors<br/>📦 Choose Materials<br/>✨ Select Finishes<br/>📋 Switch Models<br/>🖼️ Upload Logos<br/>✏️ Add Text"]
    Review["Customer reviews<br/>3D preview"]
    Satisfied{"Satisfied<br/>with design?"}
    Redo["Continues editing"]
    AddCart["Clicks Add to Cart"]
    Behind["BEHIND THE SCENES<br/>📸 Capture preview image<br/>📤 Upload to Vercel<br/>🔗 Generate preview URL<br/>📦 Compile customization<br/>🛒 Send to Shopify cart"]
    CartDisplay["Cart displays with<br/>• Custom preview<br/>• Customized badge<br/>• All options listed"]
    Checkout["Customer proceeds<br/>to Checkout"]
    Payment["Enters payment &<br/>shipping info"]
    Complete["Order completed!"]
    Receive["YOU RECEIVE ORDER<br/>with all custom<br/>specifications"]

    Start --> Browse
    Browse --> Find
    Find --> Decide
    Decide -->|YES| YesCustom
    Decide -->|NO| NoCustom
    YesCustom --> Open
    Open --> Options
    Options --> Review
    Review --> Satisfied
    Satisfied -->|NO| Redo
    Redo --> Options
    Satisfied -->|YES| AddCart
    AddCart --> Behind
    Behind --> CartDisplay
    NoCustom --> CartDisplay
    CartDisplay --> Checkout
    Checkout --> Payment
    Payment --> Complete
    Complete --> Receive
```

---

## 📊 Diagram 3: Data Flow Between Systems

```mermaid
graph LR
    subgraph STEP1["STEP 1: INITIAL LOAD"]
        SP1["🏪 Shopify<br/>Product Page"]
        CONF1["🎮 Configurator<br/>Loads data & model"]
        CUST1["👤 Customer<br/>Sees 3D model"]
        SP1 -->|URL params<br/>product_id<br/>variant_id<br/>title<br/>price| CONF1
        CONF1 -->|3D view<br/>rendered| CUST1
    end

    subgraph STEP2["STEP 2: CUSTOMIZATION"]
        CUST2["👤 Customer<br/>Picks color"]
        CONF2["🎮 Configurator<br/>Updates state<br/>Triggers render"]
        ENG2["🎮 3D Engine<br/>Renders<br/>updated preview"]
        CUST2 -->|user input<br/>color:gray<br/>material:matte| CONF2
        CONF2 -->|render commands| ENG2
        ENG2 -->|shows updated| CUST2
    end

    subgraph STEP3["STEP 3: ADD TO CART"]
        CONF3["🎮 Configurator<br/>Captures image"]
        API["📤 Preview API<br/>Stores image<br/>Returns URL"]
        SC["🛒 Shopify Cart<br/>Receives request<br/>Adds item"]
        CUST3["👤 Customer<br/>Sees update"]
        CONF3 -->|upload image| API
        API -->|URL| CONF3
        CONF3 -->|cart data<br/>variantId<br/>quantity<br/>properties| SC
        SC -->|notification| CUST3
    end

    subgraph STEP4["STEP 4: VIEW IN CART"]
        SC2["🛒 Shopify Cart<br/>Reads preview URL"]
        API2["📤 Preview API<br/>Returns image"]
        CUST4["👤 Customer<br/>Sees preview<br/>+ properties<br/>+ Customized badge"]
        SC2 -->|fetch image| API2
        API2 -->|image data| CUST4
        SC2 -->|properties<br/>color, material,<br/>model| CUST4
    end

    STEP1 --> STEP2
    STEP2 --> STEP3
    STEP3 --> STEP4
```

---

## 📊 Diagram 4: Component Overview

```mermaid
graph TB
    subgraph SHOPIFY["🏪 SHOPIFY STORE (packthc.com)"]
        PP["📦 Product Pages<br/>Display products<br/>with prices"]
        CFB["🎨 Configure Button<br/>Links to 3D configurator"]
        CT["🛒 Cart Templates<br/>Show customization<br/>& preview images"]
        IC["🔲 iFrame Container<br/>Host 3D configurator<br/>in store pages"]
        CA["📤 Cart API<br/>Receive add to cart<br/>requests"]
        OM["📋 Order Management<br/>View customer orders<br/>& specifications"]
    end

    subgraph CONFIGURATOR["🎮 3D CONFIGURATOR<br/>(dram-product-customizer.vercel.app)"]
        ENG["⚙️ 3D Engine<br/>Three.js/R3F<br/>Renders realistic<br/>3D jar models"]
        COLORS["🎨 Color System<br/>Picker with presets<br/>harmonies, saved colors"]
        MODELS["📁 Model Library<br/>28 different jar<br/>& container models"]
        MAT["📦 Material System<br/>Standard, Matte,<br/>Glossy finishes"]
        DECOR["🖼️ Decor/Design<br/>Text, images,<br/>logos, stickers"]
        PAPI["📸 Preview API<br/>Captures & stores<br/>preview images"]
        EXPORT["💾 Export System<br/>Download preview<br/>in PNG/JPG"]
        CINT["🔗 Cart Integration<br/>Send data to<br/>Shopify cart"]
    end

    PP --> CFB
    CFB --> ENG
    ENG --> COLORS
    ENG --> MODELS
    ENG --> MAT
    ENG --> DECOR
    DECOR --> PAPI
    PAPI --> CINT
    ENG --> EXPORT
    CINT --> CA
    CA --> CT
```

---

## 📊 Diagram 5: Order Fulfillment View

```mermaid
graph TB
    Order["📋 SHOPIFY ADMIN<br/>ORDER #12345"]
    Customer["👤 Customer: John Doe<br/>📧 john@example.com<br/>📅 Date: Feb 3, 2026"]

    subgraph LINEITEM["📦 LINE ITEM"]
        Product["60 DRAM POP TOP VIAL<br/>1/2OZ - SILVER<br/>Clear Storage Jar"]
        Image["🖼️ Product Image"]
        SKU["SKU: A1-43<br/>Qty: 1<br/>Price: $31.95"]
    end

    subgraph CUSTOM["🎨 CUSTOMIZATION DETAILS<br/>(Line Item Properties)"]
        Color["🎨 Jar Color: Stone Gray"]
        Material["📦 Material: Matte"]
        Model["📋 Model Type: 60 DRAM"]
        ModelFile["📁 Model: 60 DRAM CLEAR"]
        Sticker["🏷️ Sticker Type: Clear"]
        Parts["✨ Custom Parts: 2 colored"]
        Preview["👁️ Preview Image:<br/>Click to view design"]
    end

    subgraph TOTALS["💰 TOTALS"]
        Subtotal["Subtotal: $31.95"]
        Shipping["Shipping: $5.00"]
        Total["TOTAL: $36.95"]
    end

    subgraph ACTIONS["⚙️ ACTIONS"]
        Fulfill["📦 Fulfill Items"]
        Email["📧 Email Customer"]
        Print["🖨️ Print Order"]
    end

    Order --> Customer
    Customer --> LINEITEM
    LINEITEM --> CUSTOM
    CUSTOM --> TOTALS
    TOTALS --> ACTIONS
```

---

## 📄 Quick Reference: What Each Diagram Shows

1. **Diagram 1** - Complete System Architecture
   - How customer devices connect to Shopify and Vercel
   - Where the 3D configurator runs
   - What data flows between systems

2. **Diagram 2** - Customer Journey Flow
   - Step-by-step customer experience
   - Decision points (customize or not?)
   - Behind-the-scenes processing

3. **Diagram 3** - Data Flow Between Systems
   - Initial product load
   - Customization changes
   - Add to cart process
   - Preview in cart

4. **Diagram 4** - Component Overview
   - Shopify side components
   - Configurator side components
   - What each piece does

5. **Diagram 5** - Order Fulfillment View
   - What you see in Shopify Admin
   - Customization details in orders
   - All customer specifications visible

---

## 📄 How to Use These Diagrams

1. **Share with team** - Copy diagram blocks for presentations
2. **Reference them** - Quick lookup when explaining the system
3. **View in GitHub** - Mermaid diagrams render automatically on GitHub
4. **Print them** - These diagrams print cleanly with Mermaid rendering

---

_Document Version: 2.0 (Mermaid Updated)_
_Last Updated: February 3, 2026_
_Created for: PackTHC_

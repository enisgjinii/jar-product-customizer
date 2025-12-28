# Enterprise 3D Product Customizer 🎨✨

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Next.js](https://img.shields.io/badge/Next.js-15.0-black)
![React](https://img.shields.io/badge/React-19.0-61DAFB)
![Three.js](https://img.shields.io/badge/Three.js-R3F-black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue)

A high-fidelity, enterprise-grade 3D product customization platform built for modern e-commerce. Features real-time 3D rendering, session persistence, intelligent currency localization, and seamless social sharing.

![Demo Screenshot](/public/screenshot-demo.png)

## 🚀 Key Features

- **Hyper-Realistic 3D Rendering**: Built with `@react-three/fiber` and `@react-three/drei` for cinema-quality visuals.
- **Advanced Material System**: 10+ preset materials (Chrome, Matte, Satin, etc.) with real-time roughness/metalness overrides.
- **Decor Layer Editor**: Full WYSIWYG editor for adding text and image decals.
  - Custom Fonts (Arial, Impact, Georgia, etc.)
  - Precision Controls: Scale, Rotate, Color, Drag-n-Drop.
- **Smart Autoframing**: Automatically adjusts camera bounds for 250+ different 3D models.
- **Session Persistence 💾**:
  - **Auto-Save**: Automatically saves designs to local storage.
  - **Smart Restore**: Resumes previous sessions seamlessly with a "Welcome Back" notification.
- **Global Localization 🌍**:
  - **Real-Time Currency**: Server-side conversion via `exconvert.com`.
  - **IP-Based Auto-Detection**: Instantly detects user's country (IP) to set correct currency (EUR, GBP, JPY, etc.) without prompts.
- **Advanced UX/UI**:
  - **Share Designs**: One-click link copying with instant feedback.
  - **Network Aware**: "Offline/Online" status alerts to prevent data loss.
  - **Dark/Light Mode**: Circular reveal animations using View Transition API.
- **Enterprise Cart Integration**: Rich payload generation for Shopify/Squarespace (Metafields, Properties, 4K Image Exports).
- **Performance Optimized**:
  - React 19 Concurrent Features.
  - Draco Compression.
  - Dynamic loading skeletons.

## 🛠️ Tech Stack

- **Framework**: [Next.js 15](https://nextjs.org/) (App Router, Server Actions)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **3D Engine**: [React Three Fiber](https://docs.pmnd.rs/react-three-fiber) (Three.js)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/)
- **UI Components**: [shadcn/ui](https://ui.shadcn.com/) (Radix Primitives)
- **Notifications**: [React Hot Toast](https://react-hot-toast.com/)
- **State Management**: React Hooks & Context
- **Icons**: [Lucide React](https://lucide.dev/)

## 📦 Installation

### Prerequisites

- Node.js 18+
- pnpm 8+ (Preferred)

### Getting Started

1. **Clone the repository**

   ```bash
   git clone https://github.com/enisgjinii/jar-product-customizer.git
   cd jar-product-customizer
   ```

2. **Install Dependencies**

   ```bash
   pnpm install
   ```

3. **Set Environment Variables**
   Create a `.env.local` file:

   ```env
   # API Key for Currency Conversion (exconvert.com)
   NEXT_PRIVATE_CURRENCY_API_KEY=your_api_key_here
   ```

4. **Run Development Server**

   ```bash
   pnpm dev
   ```

   Open [http://localhost:3000](http://localhost:3000) to view the app.

## 🏗️ Project Structure

```
├── app/                  # Next.js App Router
│   ├── actions/          # Server Actions (Currency, Cart, Models, Location)
│   ├── layout.tsx        # Root Layout & ThemeProvider
│   └── page.tsx          # Entry point
├── components/           # React Components
│   ├── ui/               # Reusable UI (Button, Slider, Card, ModeToggle)
│   ├── product-customizer.tsx  # Main Logic Core
│   ├── texture-editor.tsx      # Canvas Layering Logic
│   └── ...
├── lib/                  # Utilities (Currency, ClassNames)
├── public/               # Static Assets (Models, Icons)
└── styles/               # Global CSS
```

## 🤝 Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for details on how to get started.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.

---

Built with ❤️ by [Enis Gjini](https://github.com/enisgjinii)

# Deployment Guide - Enterprise 3D Product Customizer

## Pre-Deployment Checklist

- [ ] All environment variables configured
- [ ] Shopify API credentials validated
- [ ] CDN/cloud storage setup complete
- [ ] SSL certificates configured
- [ ] Database backups in place
- [ ] Performance testing completed
- [ ] Security audit passed
- [ ] Analytics configured
- [ ] Error monitoring setup

## Local Development

```bash
# Install dependencies
pnpm install

# Start dev server
pnpm dev

# Run type checking
pnpm tsc --noEmit

# Run linting
pnpm lint
```

## Build Process

```bash
# Production build
pnpm build

# Test build output
pnpm start

# Analyze bundle size
npm install -g @next/bundle-analyzer
ANALYZE=true pnpm build
```

## Deployment Options

### Option 1: Vercel (Recommended for Next.js)

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# Deploy to production
vercel --prod
```

**Benefits:**

- Zero-configuration deployment
- Automatic HTTPS
- Edge functions support
- Analytics included
- Automatic rollbacks

### Option 2: Docker

Create `Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml ./

# Install dependencies
RUN npm install -g pnpm
RUN pnpm install --frozen-lockfile

# Copy source code
COPY . .

# Build application
RUN pnpm build

# Expose port
EXPOSE 3000

# Start application
CMD ["pnpm", "start"]
```

Build and run:

```bash
docker build -t 3d-customizer .
docker run -p 3000:3000 \
  -e SHOPIFY_STORE_DOMAIN=your-store.myshopify.com \
  -e SHOPIFY_STOREFRONT_TOKEN=your_token \
  3d-customizer
```

### Option 3: AWS (Amplify, EC2, or ECS)

#### AWS Amplify

```bash
# Install Amplify CLI
npm install -g @aws-amplify/cli

# Initialize
amplify init

# Deploy
amplify publish
```

#### AWS ECS with Docker

```bash
# Create ECR repository
aws ecr create-repository --repository-name 3d-customizer

# Push Docker image
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin your-account.dkr.ecr.us-east-1.amazonaws.com
docker tag 3d-customizer your-account.dkr.ecr.us-east-1.amazonaws.com/3d-customizer
docker push your-account.dkr.ecr.us-east-1.amazonaws.com/3d-customizer

# Deploy to ECS cluster
aws ecs update-service --cluster production --service 3d-customizer --force-new-deployment
```

### Option 4: Google Cloud Run

```bash
# Configure gcloud
gcloud config set project YOUR_PROJECT_ID

# Build image
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/3d-customizer

# Deploy
gcloud run deploy 3d-customizer \
  --image gcr.io/YOUR_PROJECT_ID/3d-customizer \
  --platform managed \
  --region us-central1 \
  --set-env-vars SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
```

## Post-Deployment Configuration

### 1. Shopify Store Setup

1. Go to Shopify Admin → Settings → Apps and integrations
2. Create a custom app
3. Get Storefront API credentials
4. Add to `.env` on your server:

```env
SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
SHOPIFY_STOREFRONT_TOKEN=your_token
```

### 2. CDN Configuration

Configure CloudFlare, Cloudinary, or AWS CloudFront for:

- GLB model caching
- Image export storage
- Video hosting
- SSL termination

### 3. Database Setup (if needed)

For order tracking and user customizations:

```sql
CREATE TABLE customizations (
  id UUID PRIMARY KEY,
  user_id VARCHAR(255),
  product_id VARCHAR(255),
  customization_data JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (user_id),
  INDEX (product_id)
);

CREATE TABLE exports (
  id UUID PRIMARY KEY,
  customization_id UUID REFERENCES customizations(id),
  export_type VARCHAR(50),
  file_url VARCHAR(2048),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### 4. Monitoring & Logging

#### Sentry (Error Tracking)

```typescript
// sentry.server.config.ts
import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 1.0,
});
```

#### Google Analytics

Configure in `_document.tsx`:

```typescript
import Script from "next/script"

export default function Document() {
  return (
    <html>
      <head>
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${process.env.NEXT_PUBLIC_GA_ID}`}
          strategy="afterInteractive"
        />
        <Script
          id="google-analytics"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${process.env.NEXT_PUBLIC_GA_ID}');
            `,
          }}
        />
      </head>
      <body>{/* ... */}</body>
    </html>
  )
}
```

## Performance Optimization

### Image Optimization

```typescript
import Image from "next/image"

export default function OptimizedImage() {
  return (
    <Image
      src="/model-thumbnail.jpg"
      alt="Product"
      width={400}
      height={400}
      priority
      quality={75}
    />
  )
}
```

### Model Preloading

```typescript
// In your layout or page component
import { useEffect } from "react"

export default function Page() {
  useEffect(() => {
    // Preload critical models
    const link = document.createElement("link")
    link.rel = "preload"
    link.as = "fetch"
    link.href = "/DRAM Download Dec 27 2025/6 DRAM GLB/model.glb"
    document.head.appendChild(link)
  }, [])

  return <ProductCustomizer />
}
```

### Caching Strategy

Add to `next.config.mjs`:

```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.example.com",
      },
    ],
    formats: ["image/webp", "image/avif"],
  },
  headers: async () => {
    return [
      {
        source: "/api/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, s-maxage=3600",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
```

## Security Checklist

- [ ] Enable HTTPS
- [ ] Configure CORS properly
- [ ] Implement rate limiting
- [ ] Validate all user inputs
- [ ] Use environment variables for secrets
- [ ] Enable CSP headers
- [ ] Implement CSRF protection
- [ ] Regular security updates
- [ ] Monitor for vulnerabilities

## Monitoring & Alerts

### Key Metrics to Monitor

1. **Performance**
   - Page load time
   - Time to Interactive (TTI)
   - First Contentful Paint (FCP)

2. **Reliability**
   - Error rate
   - Uptime percentage
   - API response times

3. **Business**
   - Cart completion rate
   - Export usage
   - Customization popularity

### Alert Thresholds

```bash
# Error rate > 1%
# API response time > 500ms
# Uptime < 99.9%
# Database CPU > 80%
```

## Rollback Procedure

If issues occur after deployment:

```bash
# Vercel
vercel rollback

# Docker/Kubernetes
kubectl rollout undo deployment/3d-customizer

# AWS
aws codedeploy stop-deployment --deployment-id d-EXAMPLE12345
```

## Update Procedure

```bash
# 1. Create new version tag
git tag -a v1.1.0 -m "Release version 1.1.0"
git push origin v1.1.0

# 2. Test in staging
git checkout staging
git merge main

# 3. Deploy to production
git checkout main
git merge staging
pnpm build
pnpm deploy
```

## Troubleshooting

### Issue: Models not loading in production

**Solution:**

- Check CORS headers
- Verify file paths
- Check CDN configuration
- Validate permissions

### Issue: High memory usage

**Solution:**

- Enable garbage collection
- Reduce cache size
- Optimize model geometry
- Implement memory pooling

### Issue: Slow video export

**Solution:**

- Reduce resolution
- Lower FPS
- Compress video afterwards
- Use hardware acceleration

## Support & Contact

For deployment issues, contact:

- Dev Team: dev@example.com
- Ops Team: ops@example.com
- Emergency: +1-XXX-XXX-XXXX

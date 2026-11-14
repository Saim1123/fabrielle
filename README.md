# Fabrielle

**Premium Pakistani Fashion, Delivered Worldwide.**

Fabrielle is a premium Pakistani women's fashion brand offering traditional and contemporary South Asian outfits, festive wear, party dresses, and ready-to-wear collections.

This repository contains the source code for Fabrielle's custom-built e-commerce platform, designed to deliver an elegant shopping experience to customers across the USA, UK, and Europe.

## Project Status

🚧 Under Development

## Tech Stack

| Technology | Purpose |
|---|---|
| Next.js | Frontend application |
| TypeScript | Type safety |
| Tailwind CSS | Styling |
| shadcn/ui | UI components |
| NestJS | Backend REST API |
| PostgreSQL | Database |
| Prisma | ORM |
| Better Auth | Authentication |
| Zod | Schema validation |
| Cloudflare R2 | Image and file storage |
| Resend | Transactional emails |
| Docker | Containerization |

*Technology choices are the planned architecture and may evolve during development.*

## Project Structure

```text
fabrielle/
│
├── frontend/              # Next.js storefront
│
├── backend/               # NestJS REST API
│
├── docker/                # Docker configuration
│
├── docs/                  # Project documentation
│
├── .gitignore
├── README.md
└── .env.example
```

## Getting Started

### Prerequisites

Make sure you have installed:

- Node.js (LTS)
- npm or your chosen package manager
- PostgreSQL
- Git
- Docker (optional for local development)

### 1. Clone the Repository

```bash
git clone <repository-url>
cd fabrielle
```

### 2. Install Dependencies

Frontend:

```bash
cd frontend
npm install
```

Backend:

```bash
cd backend
npm install
```

### 3. Configure Environment Variables

Create environment files using the examples:

```bash
# Root directory
cp .env.example .env
```

Configure the required environment variables for the frontend and backend.

Never commit actual credentials, API keys, or secrets.

### 4. Start Development Servers

Start the frontend:

```bash
cd frontend
npm run dev
```

Start the backend in a separate terminal:

```bash
cd backend
npm run start:dev
```

## Development Guidelines

- Keep frontend and backend code separated.
- Use TypeScript throughout the application.
- Follow consistent naming conventions.
- Write reusable components and services.
- Validate incoming API requests.
- Never expose sensitive environment variables.
- Keep database schema changes in version control.
- Write meaningful Git commit messages.

## Design Direction

Fabrielle follows a premium, elegant, and feminine visual identity.

### Brand Colors

| Color | Hex |
|---|---|
| Warm Ivory | `#FAF7F2` |
| Soft Beige | `#F0E9E0` |
| Dark Charcoal | `#292522` |
| Warm Gray | `#77716B` |
| Light Taupe | `#E3DAD0` |
| Sienna Brown | `#A0522D` |

The overall design emphasizes elegant typography, generous whitespace, editorial-style product photography, and a refined shopping experience.

## Target Market

- United States
- United Kingdom
- Europe

## Deployment

Planned infrastructure:

- Frontend: VPS / Next.js hosting
- Backend: Dockerized NestJS application
- Database: PostgreSQL
- File storage: Cloudflare R2
- DNS and CDN: Cloudflare
- CI/CD: GitHub Actions

## License

Proprietary. All rights reserved.

Fabrielle is a private commercial project. Unauthorized copying, redistribution, or commercial use of this code is prohibited.

---

**Fabrielle — Timeless Elegance, Modern Expression.**

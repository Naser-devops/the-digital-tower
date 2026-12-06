<div align="center">

# THE DIGITAL TOWER

### Beyond Code. Inside My World.

An immersive, interactive 3D developer portfolio by **Naser Bader**.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-3D-black?logo=three.js)](https://threejs.org/)
[![Blender](https://img.shields.io/badge/Blender-3D%20Production-E87D0D?logo=blender&logoColor=white)](https://www.blender.org/)
[![GSAP](https://img.shields.io/badge/GSAP-Animation-88CE02)](https://gsap.com/)
[![Vite](https://img.shields.io/badge/Vite-Build-646CFF?logo=vite&logoColor=white)](https://vite.dev/)

</div>

---

![The Digital Tower](docs/images/tower-hero.jpg)

## Overview

THE DIGITAL TOWER reimagines the traditional developer
portfolio as a freely explorable architectural experience.

Instead of navigating conventional portfolio pages,
visitors enter a six-floor interactive tower, explore
professional exhibitions, discover software projects,
and experience a functioning panoramic elevator.

The project combines creative frontend development,
real-time 3D rendering, architectural design, physics,
interactive storytelling, and professional presentation.

## The Six Floors

| Floor | Exhibition |
|---|---|
| F01 | Reception & Professional Profile |
| F02 | Frontend & Creative Studio |
| F03 | Backend Engineering Lab |
| F04 | AWS & Cloud Computing |
| F05 | Cybersecurity & Networking |
| F06 | Rooftop & Contact |

![Reception](docs/images/reception.jpg)

## Key Features

- Real-time interactive 3D architecture.
- Six individually designed and illuminated floors.
- First-person exploration with collision detection.
- Physical panoramic elevator with animated doors.
- Direct floor navigation and cinematic transitions.
- Walking and sprint movement.
- Nineteen interactive architectural hotspots.
- WebGL-powered project gallery.
- Seven published project case studies.
- GSAP and ScrollTrigger animations.
- Independent Classic Portfolio.
- Keyboard and touch controls.
- Responsive layouts and reduced-motion support.
- Public professional profile and downloadable resume.

## Featured Projects

| Project | Focus |
|---|---|
| AURELIS | Luxury real estate experience |
| STACK HOUSE | Cinematic restaurant website |
| VELORA | Interactive perfume e-commerce |
| YALLA CAR | Car rental platform |
| TAQWEEM | AI-assisted dental platform |
| GymReserve | Gym reservation system |
| StudentHub | Educational platform |

## Technology Stack

| Layer | Technologies |
|---|---|
| Application | React, JavaScript, Vite |
| 3D Rendering | Three.js, React Three Fiber, Drei |
| 3D Production | Blender, GLB assets |
| Physics | Rapier 3D |
| Animation | GSAP, ScrollTrigger, WebGL |
| Media | WebP, GLB, PhotoSwipe |
| Quality Assurance | Oxlint, Axe, Python, browser testing |

## System Architecture

```mermaid
flowchart TD
    A[React Application] --> B[Immersive Experience]
    A --> C[Classic Portfolio]
    B --> D[Three.js Rendering]
    B --> E[Rapier Physics]
    B --> F[Navigation and Elevator]
    B --> G[WebGL Gallery]
    C --> H[Project Case Studies]
    G --> H
    D --> I[Blender GLB Assets]
    F --> J[Interaction System]
    H --> K[Exhibition Registry]
```

## Navigation and Controls

| Control | Action |
|---|---|
| W / A / S / D | Move |
| Mouse | Look around |
| Shift + Movement | Sprint |
| E | Interact |
| Touch controls | Mobile exploration |
| Floor directory | Direct floor navigation |

## Project Structure

```text
digital-tower-release/
├── public/          # Models, textures and portfolio media
├── src/
│   ├── tower/       # 3D architectural environment
│   ├── elevator/    # Elevator system
│   ├── player/      # Movement and player controls
│   ├── navigation/  # Navigation and floor selection
│   ├── exhibitions/ # Interactive exhibitions
│   ├── portfolio/   # Professional content
│   └── experience/  # Immersive and Classic experiences
├── scripts/         # Build and verification tools
├── qa/              # Approved integrity manifests
├── package.json
└── vite.config.js
```

## Getting Started

### Prerequisites

- Node.js compatible with the installed Vite version
- npm
- A modern WebGL-capable browser
- Python 3.11+ for integrity verification

### Installation

```bash
npm ci
npm run dev
```

### Production Build

```bash
npm run build
npm run preview
```

### Code Quality and Integrity

```bash
npm run lint
python scripts/verify-release.py
```

On Windows, the verification script can also be executed
using:

```powershell
py -3 scripts/verify-release.py
```

Run the production build before integrity verification.

## Application Routes

| Route | Purpose |
|---|---|
| `/` | Immersive tower experience |
| `/work` | Selected Work gallery |
| `/classic/` | Classic Portfolio |
| `/exhibitions/project.<identifier>` | Direct project exhibition |

## Quality Assurance

The final development quality gate covered:

- 26 application routes across four viewport sizes.
- 104 browser screenshots.
- 19 interactive architectural hotspots.
- All six floors and elevator functionality.
- 33 player movement tests.
- Keyboard, touch and reduced-motion behavior.
- Automated accessibility checks.

The current standalone integrity verification passed:

| Verification | Result |
|---|---|
| Approved tower assets | 92/92 |
| Engine files | 22/22 |
| Project covers | 6/6 |
| Production build | Passed |
| Resume integrity | Passed |

Mobile and tablet testing was performed using browser
emulation. Historical browser recordings and local QA
artifacts are not included in this repository.

## Asset Provenance

The architectural environment includes project-specific
models, materials, textures, lighting and original
procedural city geometry produced using Blender.

Some baseline assets originate from owner-supplied
production packages. Third-party materials remain subject
to their respective rights and attribution requirements.

No blanket redistribution license is asserted for
third-party or owner-supplied assets.

- [Asset provenance](docs/provenance/ASSET_PROVENANCE.md)
- [City provenance](docs/provenance/CITY_PROVENANCE.md)

## Author

**Naser Bader**

Full-Stack Developer | Creative Frontend | AWS Cloud |
Web Security

- [GitHub](https://github.com/Naser-devops)
- [LinkedIn](https://www.linkedin.com/in/naser-cloud/)

---

<div align="center">

**THE DIGITAL TOWER**

Beyond Code. Inside My World.

Built with engineering, creativity, and a little ambition.

</div>


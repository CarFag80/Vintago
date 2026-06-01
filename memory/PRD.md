# Vintago — PRD

## Original Problem
Vintago is a responsive web app that reconstructs a traveler's route from existing photos using EXIF metadata, timeline grouping, map visualization, and manual stop confirmation. Phase 1 is a fully client-side experience: upload photos, parse EXIF in-browser, group by day, plot GPS pins on a Leaflet/OSM map, drop manual stops, export to JSON, and persist via localStorage under `vintago_journey_v1`.

## Architecture
- **Frontend**: React 19 (JavaScript), React Router v7, Tailwind, shadcn/ui, Sonner toasts.
- **EXIF parsing**: `exifr` (client-side only).
- **Map**: Leaflet + react-leaflet with OpenStreetMap tiles. Custom DivIcons for status colors.
- **State**: React Context + reducer (`JourneyContext`), hydrated from and persisted to `localStorage` (`vintago_journey_v1`).
- **Backend**: FastAPI / MongoDB are reserved infrastructure for Phase 2 (currently untouched and not used by the app).

## User Personas
- Travelers with large photo libraries.
- Privacy-conscious users who want a no-paid-services, no-upload workflow.

## Core Features (Phase 1 — Implemented)
- Drag-and-drop or file-picker upload (JPG/PNG), with duplicate detection by deterministic ID.
- EXIF extraction (date, GPS, camera make/model). Photos without GPS surface as "Location unknown".
- Timeline grouped by day with expandable cards, thumbnail grids, per-day stats.
- "Unknown date" bucket for photos lacking valid EXIF timestamps.
- Map view with status-colored pins (moss green = confirmed, gray = needs confirmation, terracotta = manual stop).
- Click-to-drop manual stop creation with name, date, lat/lng, and photo association.
- Stop editing & deletion (in shipping pass).
- Journey Summary with counts (days, stops, photos, GPS), chronological dashed route polyline across stops, ordered stops list.
- Export to `journey-YYYY-MM-DD.json` (strips heavy data URLs to keep file lean).
- Clear-all with confirmation modal.
- Mobile-responsive layouts and accessible focus/keyboard support.

## Implementation Status (2026-02)
- [x] App shell, top navigation, route layout.
- [x] Upload flow with EXIF parsing + progress + duplicate filter.
- [x] Timeline with expandable day cards and "unknown date" handling.
- [x] Map with custom markers, popups, click-to-create stops.
- [x] Manual stop form with edit/delete and photo linking.
- [x] Journey summary, polyline route, JSON export, clear-all.
- [x] Material Design 3 / "Organic & Earthy" theming (terracotta + moss + sand palette, Outfit + DM Sans typography).
- [x] localStorage persistence with hydration.

## Prioritized Backlog
- **P1**: Reverse-geocoding (free-tier) to label stops automatically.
- **P1**: Per-photo metadata side panel.
- **P2**: Bulk-stop suggestions from GPS clustering / timestamp gaps.
- **P2**: FastAPI + MongoDB sync, accounts, shareable links.
- **P2**: AI-generated trip captions.

## Next Tasks
- Validate end-to-end behavior across upload → timeline → map → summary → export → clear via testing agent.
- Add inline tests for malformed EXIF resilience (already guarded but worth automated coverage).

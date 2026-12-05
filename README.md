# Sanvi's Olympiad Prep Studio

A private, PIN-protected SOF Olympiad exam-hall simulator & OMR auto-grader hosted at **https://aravindkanna.github.io/sanvi/**.

## Features
- **4 Preloaded 50-Question Starter Mocks** (IMO Class 5 & 6, NSO Class 5 & 6) with 100% verified answer keys and step-by-step explanations.
- **Distraction-Free Exam Hall:** Retina `pdfjs-dist` `<canvas>` PDF viewer (works on iPad Safari, phones, laptops), pinned top-right escalating countdown timer, Web Audio chimes, Strict Exam Hall Mode, and an optional side-by-side Digital Bubble Pad.
- **Printable Single-Page OMR Sheet + In-Browser CV Scanner:** Shared normalized geometry (`omrLayout.ts`), integral-image adaptive thresholding, 4-corner fiducial detection, 3×3 homography, manual 4-corner drag adjustment, and fast keyboard fallback.
- **Gamification & Mistake Review:** Ollie the Olympiad Owl mascot, Explorer XP, 6 Ranks, 7 Trophy Badges, Daily Streaks, Retake Progress Timeline, Mistake Buster Drill, and 1-tap Parent/WhatsApp Scorecard copy.
- **Private Parent Portal (PIN `9999`):** Upload purchased/school PDFs (up to 50 MB) privately into local `IndexedDB`, bulk-paste answer keys & explanations, customize PINs & student name, and Export/Import Family Study Packs across devices.

## Default Local PINs
- **Student PIN:** `2025`
- **Parent / Admin PIN:** `9999`
*(Both can be changed anytime inside the Parent Portal.)*

## Scripts
```bash
npm install
npm run generate:starters   # Regenerates 4 starter PDFs + manifest.json
npm run test:omr            # Runs 50-question tilted/shadowed CV OMR accuracy test
npm run dev                 # Local dev server
npm run build               # Production build for /sanvi/
```


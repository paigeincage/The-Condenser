# Condenser Unified

Condenser Unified combines the production Condenser punch-list platform with the camera, voice, and Meta-ready walk experience from the standalone field mockup.

## Included workflows

- Authenticated projects, punch lists, contacts, and per-user data isolation
- PDF, DOCX, spreadsheet, text, and document-image extraction with deterministic rules and bundled offline OCR (no AI credits)
- Browser voice transcription followed by Claude classification and review
- Guided phone-camera walks that pair each photo with a spoken or typed issue
- Persistent walk sessions and item photos
- A top-level Playbooks library, beginning with a neutral 89-day home-build schedule
- Option-aware task planning with Today, Next, Blocked, inspection, and milestone views
- Photo, note, and voice-dictated evidence attached to scheduled work
- Clearly labeled Meta-glasses simulation behind a capture-source boundary
- Trade sorting, scheduling, and user-mediated email/SMS compose flows
- Installable responsive PWA

## Capability boundaries

- Phone camera capture is real and requires HTTPS outside localhost.
- Voice uses the browser Speech Recognition API and sends only the transcript to the Condenser extraction endpoint.
- File extraction recognizes validated inspection-report profiles, structured tables, and explicit punch lists. Unknown PDF layouts are rejected instead of returning a misleading partial list.
- Scanned PDFs can OCR up to eight sparse pages per extraction. Ordinary jobsite photos without readable text still require a typed or spoken issue description.
- The Meta path is a simulation until a supported Meta device SDK, application credentials, and device-link flow are supplied.
- Email and texting open the user's configured mail/SMS application. Automated provider delivery is not enabled without provider credentials and consent/audit requirements.
- The home-build playbook is a planning aid, not a substitute for approved plans, local codes, permit requirements, inspections, licensed professionals, or site-specific safety decisions.

## Local data privacy

- Offline data is stored in a separate physical IndexedDB database for each authenticated user.
- Logging out or changing accounts detaches and deletes the prior account's local database before the next account becomes active.
- Offline project/contact fallbacks are used only for genuine network failures, never for authenticated HTTP errors.
- On the first run after this privacy upgrade, only legacy projects, items, contacts, and local item photos with provable server ownership are copied. Ambiguous data from the former shared browser database is removed instead of being assigned to whichever user logs in next.

## Local development

```bash
npm install
npm run dev
```

Run the API separately:

```bash
npm run dev:server
```

## Production

```bash
npm run build
npm start
```

Railway uses `npm run start:railway`, which applies committed Prisma migrations before starting Express.

Required variables are documented in `.env.example`. Persistent uploads require a Railway volume and `UPLOADS_DIR` pointing at its mount path.

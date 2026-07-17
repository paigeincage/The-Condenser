# Condenser Unified

Condenser Unified combines the production Condenser punch-list platform with the camera, voice, and Meta-ready walk experience from the standalone field mockup.

## Included workflows

- Authenticated projects, punch lists, contacts, and per-user data isolation
- PDF, document, spreadsheet, and photo extraction with Claude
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
- The Meta path is a simulation until a supported Meta device SDK, application credentials, and device-link flow are supplied.
- Email and texting open the user's configured mail/SMS application. Automated provider delivery is not enabled without provider credentials and consent/audit requirements.
- The home-build playbook is a planning aid, not a substitute for approved plans, local codes, permit requirements, inspections, licensed professionals, or site-specific safety decisions.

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

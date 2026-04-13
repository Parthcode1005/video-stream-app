# User Manual

## Getting Started

### Creating an Account

1. Navigate to the application URL
2. Click **Register** on the login page
3. Fill in your name, email, organisation (optional), and password (min 6 characters)
4. Click **Register** to create your account
5. You'll be automatically logged in and redirected to the Dashboard

### Logging In

1. Enter your email and password on the login page
2. Click **Sign In**
3. Your session persists until you log out (tokens refresh automatically)

---

## Dashboard

The Dashboard is your home screen, showing:

- **Summary Cards:** Total videos, currently processing, safe count, and flagged count — these are **global** counts for your account (or all videos if you are an admin), not just the eight items in Recent Uploads
- **Processing Now:** Live progress bars for any videos being analyzed (updates in real-time via WebSocket)
- **Recent Uploads:** Grid of your most recent videos with status badges

---

## Uploading Videos

1. Click **Upload** in the navigation bar (requires Editor or Admin role)
2. **Select a video** by clicking the drop zone or dragging a file onto it
   - Accepted formats: MP4, WebM, MOV, AVI
   - Maximum size: 500MB
3. Edit the **Title** (auto-filled from filename)
4. Optionally add a **Description**
5. Optionally add **Categories** as comma-separated tags (for example: `tutorial, demo`)
6. Click **Upload & Process**

### Suggested demo journey (evaluators)

1. Register and log in as an **Editor**, upload a short clip with categories.
2. Watch the **Dashboard** processing progress in real time.
3. If the item is **flagged**, open the **Video** page and use **Approve**, **Reject**, or (as **Admin**) **Override** from the library, player, or Admin panel.
4. On the **Player**, pick **720p** if a variant exists; playback uses a short-lived stream URL behind the scenes.
5. Filter the **Library** by category or sensitivity to show metadata filters.

### What happens next:

1. **Upload progress bar** shows file transfer progress (0-100%)
2. Once uploaded, the **processing progress bar** appears showing:
   - Metadata extraction
   - Thumbnail generation
   - Keyframe extraction
   - Sensitivity analysis
   - Stream optimization
3. When complete, you're automatically redirected to the video player

---

## Video Library

Access via **Library** in the navigation bar.

### Filtering Videos

Use the filter bar at the top:
- **Search:** Type to filter by title
- **Status:** All / Processing / Completed / Failed
- **Classification:** All / Safe / Flagged / Pending
- **Sort:** Newest, Oldest, Largest, Smallest, Title A-Z

### Video Cards

Each card shows:
- Thumbnail preview (or placeholder icon)
- Title
- Status badge (processing/completed/failed)
- Sensitivity badge (safe/flagged)
- File size and upload date
- Duration overlay

Click any card to open the video player.

---

## Video Player

The player page shows:
- **Video player** with native HTML5 controls (play, pause, seek, volume, fullscreen)
- **Sensitivity badge** showing safe or flagged classification
- **Metadata panel:** duration, file size, upload date, format
- **Sensitivity score:** percentage and classification details
- **Delete button** (if you own the video or are an admin)

Videos must finish processing before streaming is available.

---

## Admin Panel (Admin Role Only)

Access via **Admin** in the navigation bar.

### Users Tab
- View all registered users
- Change roles using the dropdown (Viewer, Editor, Admin)

### All Videos Tab
- View every video across all users/organisations
- See uploader name, status, classification, size
- Delete any video

### Settings Tab
- Configure maximum upload file size
- Set **per-frame max** sensitivity threshold (combined unsafe score for porn + sexy + hentai on any sampled frame)
- Set **average unsafe** threshold (same combined score averaged across sampled frames)
- Save changes (values apply to **new** processing runs after save)

---

## Roles

| Role | Can View | Can Upload | Can Delete Own | Can Manage Users | Can See All Videos |
|------|----------|-----------|----------------|------------------|--------------------|
| Viewer | Yes | No | No | No | No |
| Editor | Yes | Yes | Yes | No | No |
| Admin | Yes | Yes | Yes | Yes | Yes |

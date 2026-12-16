<h1 align="center">💙 K&amp;G Log</h1>

<p align="center">
  <strong>Two people. Quick hourly moments. One private Logus-inspired vlog journal.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-App%20Router-000000?style=for-the-badge&logo=nextdotjs&logoColor=white">
  <img src="https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white">
  <img src="https://img.shields.io/badge/Supabase-Auth%20%7C%20Storage%20%7C%20Realtime-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white">
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
  <img src="https://img.shields.io/badge/Vercel-Deployed-000000?style=for-the-badge&logo=vercel&logoColor=white">
</p>

---

# 🎯 About The Project

**K&G Log** is a private, two-person hourly mini-vlog web application designed around the look and feel of **Logus**.

Instead of heavy, noisy social feeds:

> *"Post once a month and scroll past strangers."*

K&G Log is built for:

> **Quick 3s, 5s, or 8s daily check-ins, shared hourly timestamps, likes, comments, and a combined Story Recap between two people.**

The application uses **Next.js (App Router)**, **Tailwind CSS v4**, and **Supabase** (Auth, Storage, and Realtime) inside a pitch-black interface framed by a signature fluorescent sky-blue (`#5B8DEF`) border.

---

# ✨ Key Features

## 🎥 Mobile Camera & Tap-to-Focus

Record short moments right from your phone or browser with a custom camera recorder:

- ⏱️ **Clip Lengths:** Choose between `3s`, `5s`, or `8s` recordings
- 🎯 **Mobile Tap-to-Focus:** Tap anywhere on the live preview to trigger focus and show an animated focus reticle
- 🔄 **Camera Flip:** Switch smoothly between front and rear cameras
- 🎞️ **Instant Preview & Caption:** Loop your recorded clip, add a quick note, or retake before posting

### Clip Size & Quality Tuning

| Clip Length | Target Encoding | Approximate Size | Purpose |
|---:|---|---|---|
| `3s` | ~1.15 Mbps video + 64 kbps audio | `~350–450 KB` | Fast uploads & low storage footprint |
| `5s` | ~1.15 Mbps video + 64 kbps audio | `~600–750 KB` | Quick scene or mood updates |
| `8s` | ~1.15 Mbps video + 64 kbps audio | `~950 KB–1.2 MB` | Slightly longer moments |

---

# 🕒 Logus-Style Hourly Timeline

The home feed organizes moments by day and hour with clean visual cues:

- ☁️ **Cream Hour Badges (`12:00`, `13:00`, ...)** above hourly slots
- 🫧 **Dotted "Tap to shoot" Card** when your current hour slot is still open
- 🃏 **Rounded Vlog Cards** featuring sender avatar and name, centered timestamp and caption, visible video preview, and bottom-right badges
- 📅 **Date Picker (`Today ▾`)** to jump across days and review past logs

---

# 💬 Likes & Comments

Every posted vlog supports lightweight interaction between both users:

- 🩷 **Like Toggle:** Tap the heart badge on a card or inside the full-screen player to like or unlike a clip
- 💬 **Comment Drawer:** Tap the speech-bubble badge to view existing replies and post new comments
- ⚡ **Realtime Sync:** New clips, likes, and comments appear via Supabase Realtime without manual reloads

---

# 🎬 Story Recap & Downloads

Watch the day unfold from start to finish:

- ▶️ **Combined Story Recap:** Plays clips from both Kartik and Gawan for the selected date in chronological order
- ⏭️ **Tap Navigation:** Step forward or backward across clips with progress bars at the top
- ⬇️ **Clip Download:** Save any video clip directly to your device from the card or Story Recap view

---

# 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| ⚛️ **Next.js (App Router)** | React framework, routing, and server/client pages |
| 💨 **Tailwind CSS v4** | Utility styling, dark theme, and `#5B8DEF` screen border |
| 🔤 **Plus Jakarta Sans &amp; Fredoka** | Rounded Logus-inspired typography |
| 🗄️ **Supabase Postgres** | Vlog metadata, likes (`reactions`), and `comments` JSONB array |
| 📦 **Supabase Storage** | Private `vlogs` bucket with signed playback URLs |
| 🔄 **Supabase Realtime** | Live feed updates for new clips, likes, and comments |
| ▲ **Vercel** | Hosting and continuous Git deployments |

---

# 🌟 Highlights

### Private Two-Person Space
Built specifically for two people to share everyday snapshots without public social-media clutter.

### Signature Logus Aesthetic
Combines a pitch-black canvas, rounded fonts, cream hour pills, a floating bottom glass dock, and a fluorescent sky-blue (`#5B8DEF`) viewport lining.

### Storage-Conscious Media
Keeps individual clips small (~350–450 KB for 3s) so a 1 GB Supabase free storage quota goes a long way.

### Seamless Mobile Experience
Responsive layout with sticky top navigation, tap-to-focus camera controls, and browser notification support for partner posts.

---

# 🔮 Future Improvements

Potential future enhancements include:

- 🎚️ **Recap Filters:** Filter Story Recap by All clips, Kartik only, or Gawan only
- 😊 **Expanded Emoji Reactions:** Add quick emoji choices alongside the heart like button
- 🔔 **Push Notifications:** Deeper mobile web push alerts for new clips and comments
- 🗂️ **Monthly Highlights &amp; Search:** Browse captions or jump quickly to favorite dates
- 🎨 **Theme Customization:** Optional accent frame presets

---

# 👨‍💻 Author

## Kartik

**Computer Science Student | UI/UX &amp; Full-Stack Developer**

### GitHub

[github.com/kartik-5479](https://github.com/kartik-5479)

---

# ⭐ Support

If you like **K&amp;G Log**:

⭐ **Star** the repository  
🍴 **Fork** the project  
🐛 **Report** bugs  
💡 **Suggest** improvements  
📢 **Share** your feedback

---

# 📜 License

This project is licensed under the **MIT License**.

---

<p align="center">

## 💙 Small Moments. Shared Daily.

### Built with Next.js • Tailwind CSS • Supabase • Vercel

</p>

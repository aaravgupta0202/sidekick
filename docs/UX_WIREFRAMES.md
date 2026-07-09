# UX Wireframes

Low-fidelity text wireframes. Not pixel specs — these establish flow and information hierarchy for the Beta-phase visual design pass.

## 1. Pairing Screen (Desktop tray + Mobile)

```
Desktop (tray popup)                 Mobile (first launch)
┌────────────────────────┐           ┌────────────────────────┐
│  Sidekick               │           │   Scan to pair          │
│  ┌──────────────────┐   │           │                          │
│  │                  │   │           │   [ Open Camera ]        │
│  │   [ QR CODE ]     │   │           │                          │
│  │                  │   │           │   Can't scan? Enter IP   │
│  └──────────────────┘   │           │   manually →             │
│  Waiting for device...  │           │                          │
│                          │           └────────────────────────┘
│  Manual pairing code:    │
│  192.168.1.42:7331 · A1B2│
└────────────────────────┘
```

## 2. Mobile Home / Companion Switcher

```
┌────────────────────────┐
│  ● Connected — Desktop   │
│ ──────────────────────  │
│                          │
│   ▶ Media Remote         │   ← auto-activated (Spotify running)
│     (active now)         │
│                          │
│ ──────────────────────  │
│  Pinned                  │
│   OBS Stream Deck         │
│   VS Code Companion       │
│                          │
│  All Companions →         │
└────────────────────────┘
```

## 3. Permission Approval Prompt

Risk-tiered — high-risk permission families (`shell.execute`, `files.write`) get a visibly distinct, harder-to-miss treatment than low-risk ones (`notifications.show`).

```
┌────────────────────────────────┐
│  Media Remote wants to:         │
│                                  │
│  🎵 Control media playback       │
│      "Play/pause/skip the        │
│       active media session."     │
│                          [Allow] │
│                                  │
│  📋 Read clipboard                │
│      "Paste current track name   │
│       into chat."                │
│                          [Allow] │
│                                  │
│  ⚠️  Execute shell commands       │
│      HIGH RISK — this Companion  │
│      can run arbitrary commands  │
│      on your computer.           │
│                    [Deny] [Allow]│
│                                  │
│  Publisher: example-author       │
│  ✓ Signed   ⚠ Not a verified pub.│
│                                  │
│              [ Install Anyway ]  │
└────────────────────────────────┘
```

## 4. Companion Studio Canvas

```
┌───────────────────────────────────────────────────────────────┐
│ File  Edit  View        Companion Studio — Media Remote         │
├───────────┬─────────────────────────────────┬───────────────────┤
│ Components│                                   │ Properties         │
│  Button   │        ┌─────────────────┐        │ ─────────────────  │
│  Slider   │        │  Phone Preview   │        │ Selected: Button    │
│  Label    │        │  ┌───────────┐   │        │  label: "Play/Pause"│
│  Card     │        │  │Now Playing│   │        │  onPress:            │
│  Grid     │        │  │  [ ▶/❚❚ ] │   │        │   intent:            │
│  Toggle   │        │  └───────────┘   │        │    media.playPause   │
│  ...      │        └─────────────────┘        │  bind: —             │
├───────────┴─────────────────────────────────┴───────────────────┤
│ Logic Graph                                                       │
│  [Button Press] → [Check Capability: spotify] → [If true] →       │
│      [Intent: media.playPause] → [Show Toast] → [Vibrate]         │
├───────────────────────────────────────────────────────────────────┤
│ Variables · Theme · Assets · Capabilities · Permissions            │
│                                              [ QR Test ]  [ Publish]│
└─────────────────────────────────────────────────────────────────────┘
```

## 5. Live Inspector (future — SDK Maturity phase)

```
┌───────────────────────────────┬───────────────────────┐
│  Studio (attached to device)   │   Phone (live)          │
│                                 │                          │
│   Card                         │   ┌─────────────┐        │
│    └─ Label  ← highlighted      │   │ Now Playing │        │
│    └─ Button                    │   │ [tap] ← user tapped   │
│                                 │   │  ▶ / ❚❚      │        │
│  Properties (live-edit):        │   └─────────────┘        │
│   label: "Now Playing"  ← edit   │   (updates instantly,      │
│                                 │    no rebuild/restart)     │
└───────────────────────────────┴───────────────────────┘
```

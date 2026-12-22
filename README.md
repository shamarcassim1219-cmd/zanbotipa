# Zanebot for iPhone

The iPhone build of Zanebot. `lib/` is the same code as the Android app; `iphone/` holds the few parts that only an iPhone needs.
Made by Local Team.

- **Build:** every push to `main` makes `Zanebot-<version>-<build>.ipa` (Actions), and puts it under **Releases**.
- **Install:** the .ipa is not signed. Sideloadly or AltStore signs it with an Apple ID while installing. With a free Apple ID it has to be renewed every 7 days, always with the **same** Apple ID (another one makes the phone a new phone for the server).
- **Not possible on an iPhone:** the call recorder, sharing into the app from other apps, notifications from the server (paid Apple account needed), and Unity ads.
- **Admin:** Shamar > Bots > iPhone app: on / off, message, oldest build.

No server code and no secrets belong in this repo.

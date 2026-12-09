# Maestro E2E flows

The native app identifiers are configured in `app.json`:

- iOS bundle identifier: `com.honorscontract.app`
- Android package name: `com.honorscontract.app`

Build/install the development app and start its Metro server first. From the repository root, run an individual flow:

```sh
maestro test -e APP_ID=com.honorscontract.app .maestro/discover.yaml
maestro test -e APP_ID=com.honorscontract.app .maestro/rsvp.yaml
maestro test -e APP_ID=com.honorscontract.app .maestro/create-event.yaml
maestro test -e APP_ID=com.honorscontract.app .maestro/my-schedule.yaml
```

Run the complete set, or the one-flow presentation walkthrough:

```sh
maestro test -e APP_ID=com.honorscontract.app .maestro
maestro test -e APP_ID=com.honorscontract.app .maestro/smoke-demo.yaml
```

For a local simulator/emulator development build, run `npx expo run:ios` on macOS or `npx expo run:android` on Windows/macOS, then use the matching Maestro command above. Maestro's iOS Simulator flow requires macOS. The configured deep-link scheme is `honorscontract`.

## Notes

- `launchApp` restarts the app process, but demo data persists in AsyncStorage across launches. Use **Reset Demo Data** on Profile before a clean baseline run.
- Seeded fixtures include three RSVP'd upcoming events (including `Small games. Big ideas.`) and one RSVP'd past event, so `my-schedule.yaml` exercises both schedule segments.
- The Create Event native date/time picker commits its currently selected values (today/now by default). The created event therefore appears in the schedule bucket determined by that timestamp; set a future date in the picker when specifically demonstrating an Upcoming event.
- iOS commits the picker with **Done**; Android uses **Select**. The remaining selectors use visible text, accessibility labels, or `testID`s rather than coordinates.
- If the system picker exposes different confirmation text on a simulator OS version, inspect its accessibility tree with Maestro Studio and adjust that platform branch.

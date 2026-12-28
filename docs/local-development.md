# Local development

Set up once as described in the [README](../README.md).

## While changing code

Run each in its own terminal:

```bash
npm run dev:api
```

```bash
npm run dev:app
```

Press `w` for the web version (http://localhost:8081). It talks to the API on port 3000 of the same machine.

## Checks

```bash
npm test
```

```bash
npm run typecheck
```

See [testing](testing.md) for the browser tests.

## Using a tablet or phone

Put the device on the same Wi-Fi as the computer, run `npm run build` and `npm start`, and open the "On other devices" address in its browser. In the browser menu, "Add to Home screen" gives it an icon.

To keep the kitchen tablet awake, raise its screen timeout in the device settings; browsers do not allow a page to do this over plain HTTP.

### From WSL

WSL 2 has its own private network, so the printed address does not work from other devices. Two ways to fix it:

**Forward the ports** (no restart). First look up the two addresses, which can change after a restart or on another Wi-Fi:

```bash
hostname -I; ipconfig.exe | grep -A6 "adapter Wi-Fi" | grep IPv4
```

In PowerShell as administrator, replacing `WIFI_IP` and `WSL_IP`:

```powershell
3000,8081 | % { netsh interface portproxy add v4tov4 listenaddress=WIFI_IP listenport=$_ connectaddress=WSL_IP connectport=$_ }; New-NetFirewallRule -DisplayName "Food World POS test" -Direction Inbound -Protocol TCP -LocalPort 3000,8081 -RemoteAddress LocalSubnet -Action Allow
```

To undo it:

```powershell
3000,8081 | % { netsh interface portproxy delete v4tov4 listenaddress=WIFI_IP listenport=$_ }; Remove-NetFirewallRule -DisplayName "Food World POS test"
```

**Or share Windows' network** (Windows 11). Put this in `C:\Users\<you>\.wslconfig`, then run `wsl --shutdown`:

```ini
[wsl2]
networkingMode=mirrored
```

### Expo Go

Start the POS server, then the app, giving the address the tablet can reach:

```bash
cd frontend && REACT_NATIVE_PACKAGER_HOSTNAME=WIFI_IP npm run tablet
```

Scan the QR code, or type `exp://WIFI_IP:8081`. `npm run tablet` sends the smaller production version; `npm run dev:app` is slower but shows errors and reloads as you edit. The tablet needs ports 3000 and 8081, so an Expo tunnel alone is not enough.

### When something goes wrong

| Symptom | Cause |
| --- | --- |
| "Project is incompatible with this version of Expo Go" | The project uses SDK 54. Install [Expo Go 54](https://github.com/expo/expo-go-releases/releases/download/Expo-Go-54.0.8/Expo-Go-54.0.8.apk). |
| Loads forever | Force stop Expo Go in Android settings; swiping it away is not enough. |
| "Cannot read property ... of undefined" | The app and server are different versions. Restart the server. |
| "The POS is already running on port 3000" | Another copy is running. Press Ctrl+C in its terminal. |
| Cannot connect | Different Wi-Fi, a guest network that separates devices, NordVPN, or a changed address. |

## Docker

`docker compose up --build` should start the API on 3000 and the Expo web server on 8081. Not tested since the redesign.

## Data

`backend/data/` holds the database and backups and is not in git. See [database](database.md) for backups and restoring.

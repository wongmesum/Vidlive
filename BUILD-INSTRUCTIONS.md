# Tubelive v4.1 - Build Instructions

## Prerequisites

1. **Node.js** (v16 or higher)
   - Download: https://nodejs.org/
   - Verify: `node --version`

2. **npm** (comes with Node.js)
   - Verify: `npm --version`

3. **Windows OS** (for building Windows installer)

## Build Methods

### Method 1: Full Build (Installer Only - Recommended for first time)

Run the automated build script:
```bash
build.bat
```

This will:
1. Check Node.js and npm installation
2. Install all dependencies
3. Install electron-builder
4. Build the Windows installer

**Output**: `dist/Tubelive-Setup-4.1.0.exe`

### Method 2: Quick Build (After first build)

If dependencies are already installed:
```bash
build-quick.bat
```

### Method 3: Manual Build

```bash
# Install dependencies (first time only)
npm install

# Install electron-builder (first time only)
npm install --save-dev electron-builder

# Build installer
npm run build

## Portable Version

### What is Portable Version?
The portable version is a single EXE file that:
- ✅ Runs without installation
- ✅ Can be copied to USB drive
- ✅ Works on any Windows computer
- ✅ Stores data in same folder as EXE
- ✅ No registry entries
- ✅ No admin rights needed

### Build Portable Version Only

```bash
build-portable.bat
```

**Output**: `dist/Tubelive-Portable-4.1.0.exe` (~150-200 MB)

### Build All Versions (Installer + Portable)

```bash
build-all.bat
```

**Output**: 
- `dist/Tubelive-Setup-4.1.0.exe` (Installer)
- `dist/Tubelive-Portable-4.1.0.exe` (Portable)

### Using Portable Version

1. Copy `Tubelive-Portable-4.1.0.exe` to any folder
2. Double-click to run
3. All data stored in same folder
4. Can be moved to different computer
5. No uninstallation needed - just delete the folder

### Portable vs Installer

| Feature | Portable | Installer |
|---------|----------|-----------|
| Installation | Not required | Required |
| Desktop shortcut | No | Yes |
| Start menu | No | Yes |
| Registry entries | No | Yes |
| Admin rights | Not needed | May be needed |
| Uninstaller | Not needed | Included |
| Data location | App folder | AppData folder |
| Portability | High | Low |
| File size | ~150-200 MB | ~150-200 MB |

### Recommended Use Cases

**Use Portable Version when:**
- Running from USB drive
- Testing on multiple computers
- No admin rights available
- Want to keep app self-contained
- Frequently moving between computers

**Use Installer Version when:**
- Permanent installation on one computer
- Want desktop/start menu shortcuts
- Multiple users on same computer
- Professional deployment

```

## Build Output

After successful build, you'll find:
- **Installer**: `dist/Tubelive-Setup-4.1.0.exe` (~150-200 MB)
- **Unpacked**: `dist/win-unpacked/` (for testing)

## Installer Features

The generated installer includes:
- ✅ Custom installation directory selection
- ✅ Desktop shortcut creation
- ✅ Start menu shortcut
- ✅ Uninstaller
- ✅ All dependencies bundled
- ✅ FFmpeg included
- ✅ Database schema included
- ✅ All assets and locales

## Testing the Installer

1. Run `Tubelive-Setup-4.1.0.exe`
2. Follow installation wizard
3. Launch Tubelive from desktop or start menu
4. Verify all features work correctly

## Troubleshooting

### Build fails with "electron-builder not found"
```bash
npm install --save-dev electron-builder
```

### Build fails with "icon.ico not found"
Ensure `assets/icon.ico` exists. If not, the build will use default icon.

### Installer size too large
This is normal. The installer includes:
- Electron runtime (~100 MB)
- Node.js modules
- FFmpeg (~50 MB)
- Your application code

### Build takes too long
First build takes 5-10 minutes. Subsequent builds are faster (2-3 minutes).

## Distribution

Once built, you can distribute `Tubelive-Setup-4.1.0.exe`:
- Upload to GitHub Releases
- Share via download link
- Distribute on USB drives
- Host on your website

## Version Updates

To build a new version:
1. Update version in `package.json`
2. Update version in `README.md`
3. Run `build.bat`
4. New installer will be: `Tubelive-Setup-X.X.X.exe`

## Support

For build issues, check:
- Node.js version: `node --version` (should be v16+)
- npm version: `npm --version`
- Disk space: Need ~2 GB free
- Internet connection: Required for first build

---

**Built with ❤️ by PBMjayabaru**
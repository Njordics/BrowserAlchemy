# BrowserAlchemy
A grab-bag of userscripts that poke, prod, and improve the web in all the unofficial ways it never asked for.

## Installation

### Prerequisites
You need a userscript manager browser extension installed:
- **Tampermonkey** - [Chrome](https://chrome.google.com/webstore/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo) | [Firefox](https://addons.mozilla.org/en-US/firefox/addon/tampermonkey/) | [Edge](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd)
- **Violentmonkey** - [Chrome](https://chrome.google.com/webstore/detail/violentmonkey/jinjaccalgkegednnccohejagnlnfdag) | [Firefox](https://addons.mozilla.org/en-US/firefox/addon/violentmonkey/)
- **Greasemonkey** - [Firefox](https://addons.mozilla.org/en-US/firefox/addon/greasemonkey/)

### Installing Scripts

#### Method 1: Direct Installation from GitHub
1. Install a userscript manager (see Prerequisites above)
2. Click on any `.user.js` file in this repository
3. Click the "Raw" button
4. Your userscript manager should automatically prompt you to install the script

#### Method 2: Manual Installation
1. Install a userscript manager (see Prerequisites above)
2. Download the `.user.js` file you want
3. Open your userscript manager dashboard
4. Drag and drop the file, or click "Import" and select the file

#### Method 3: Install from Greasy Fork
*(Scripts will be published to Greasy Fork soon)*

## Available Scripts

### OpenFront Auto Builder
**Location:** `OpenFront-Io/openfront-auto-builder.user.js`

Enhances the OpenFront.io strategy game with automated building capabilities. Adds a small overlay that can automatically queue structure builds in three different modes:

- **Balanced Mode**: Balances economy and defense structures
- **Defense Mode**: Prioritizes defensive structures
- **Economy Mode**: Focuses on economic growth

**Features:**
- Automatic structure building based on selected strategy
- Real-time game state monitoring
- Configurable build priorities
- Works seamlessly with the OpenFront.io interface

**Compatibility:** Works on https://openfront.io/ and all subdomains

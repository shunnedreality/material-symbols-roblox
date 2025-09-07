//-- This file is because of Asphalt misbehaving

import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { blake3 } from "@noble/hashes/blake3.js";
import * as fs from "fs/promises";
import * as toml from "toml";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const ASPHALT_LOCK = resolve(__dirname, "..", "asphalt.lock.toml");
const OUTPUT_FILE = resolve(__dirname, "..", "src/assets.luau");
const ASSETS_DIR = resolve(__dirname, "..", "icons", "out");
const ASSETS_OUTLINED_DIR = resolve(ASSETS_DIR, "outlined");
const ASSETS_FILLED_DIR = resolve(ASSETS_DIR, "filled");

function toHexString(byteArray) {
    return Array.from(byteArray, (byte) => {
        // Convert each byte to a 2-digit hex string
        return ('0' + (byte & 0xFF).toString(16)).slice(-2);
    }).join('');
}

function generateLuauString(data) {
    let luauString = "-- This file is @generated. Do not edit manually.\n\n";
    luauString += "return {\n";

    // Handle 'filled' assets
    luauString += "\tfilled = {\n";
    for (const [name, id] of Object.entries(data.filled)) {
        luauString += `\t\t["${name}"] = "${id}";\n`;
    }
    luauString += "\t},\n";

    // Handle 'outlined' assets
    luauString += "\toutlined = {\n";
    for (const [name, id] of Object.entries(data.outlined)) {
        luauString += `\t\t["${name}"] = "${id}";\n`;
    }
    luauString += "\t},\n";

    luauString += "}\n";
    return luauString;
}

async function exists(
    fileOrPath
) {
    try {
        await fs.stat(fileOrPath);
        return true;
    } catch (error) {
        if (error.code !== "ENOENT") {
            console.error(error);
        }

        return false;
    }
}

async function main() {
    const lockExists = await exists(ASPHALT_LOCK);

    if (!lockExists) {
        console.error(`lockfile (${ASPHALT_LOCK}) not found!`);
        process.exit(1);
    }

    const lockFile = await fs.readFile(ASPHALT_LOCK, "utf-8");
    const lockData = toml.parse(lockFile).inputs.assets;
    const outputData = {
        outlined: {},
        filled: {}
    };

    const processDirectory = async (directoryPath, type) => {
        const files = await fs.readdir(directoryPath, { recursive: true });
        for (const file of files) {
            if (!file.endsWith('.png')) continue;

            const fullPath = resolve(directoryPath, file);
            const assetData = await fs.readFile(fullPath);
            const fileHashBytes = blake3(assetData);
            const fileHashHex = toHexString(fileHashBytes);

            const assetInfo = lockData[fileHashHex];

            if (assetInfo && assetInfo.asset_id) {
                const assetName = file.replace('.png', '')
                outputData[type][assetName] = `rbxassetid://${assetInfo.asset_id}`;
            } else {
                console.error(`No asset info found for file: ${file}`);
            }
        }
    };

    await Promise.all([
        processDirectory(ASSETS_OUTLINED_DIR, "outlined"),
        processDirectory(ASSETS_FILLED_DIR, "filled"),
    ]);

    const luauString = generateLuauString(outputData);
    await fs.writeFile(OUTPUT_FILE, luauString, "utf-8");
}

await main();
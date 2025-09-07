import { resolve, dirname } from "path";
import fs from "fs/promises";
import { fileURLToPath } from "url";
import sharp from "sharp";
import * as cheerio from "cheerio";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const OUT_DIR = resolve(__dirname, "..", "icons", "out");
const OUTLINED_DIR = resolve(OUT_DIR, "outlined");
const FILLED_DIR = resolve(OUT_DIR, "filled");
const END_ICON_SIZE = 256;
const MATERIAL_SYMBOLS_OUTLINED = "Material Symbols Outlined";
const GOOGLE_FONTS_ICON_DATA = "https://fonts.google.com/metadata/icons?key=material_symbols&incomplete=true";

exists(OUT_DIR, true);
exists(OUTLINED_DIR, true);
exists(FILLED_DIR, true);

const outlinedIconName = (icon) => 
    `https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/${icon}/default/48px.svg`;
const filledIconName = (icon) => 
    `https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/${icon}/fill1/48px.svg`;

function exists(path, make) {
    return fs.stat(path)
        .then(() => true)
        .catch(async (error) => {
            if (error.code === 'ENOENT') {
                if (make) {
                    await fs.mkdir(path, { recursive: true });
                } else {
                    console.error("Path does not exist: " + path);
                }
            }

            console.error(error);

            return false;
        });
}



async function convertSvgToPng(svgBuffer, outputPath) {
    try {
        sharp(svgBuffer)
            .resize(END_ICON_SIZE, END_ICON_SIZE)
            .png()
            .toFile(outputPath);
    } catch (error) {
        console.error(`Error converting SVG to PNG for file ${outputPath}:`, error);
    }
}

async function generatePng(
    icon,
    iconName,
    outDir
) {
    await convertSvgToPng(
        icon,
        resolve(outDir, iconName + ".png")
    )
}

async function fetchIconData() {
    const data = await fetch(GOOGLE_FONTS_ICON_DATA, {
        "method": "GET",
        "mode": "cors",
    });

    const dataString = await data.text();

    return JSON.parse(dataString.slice(5));
}

async function fetchIcons() {
    const iconData = await fetchIconData();

    if (!iconData || !iconData.icons) {
        console.error("No icon data found");
        return;
    }

    const icons = [];

    for (const icon of iconData.icons) {
        if (icon["unsupported_families"].includes(MATERIAL_SYMBOLS_OUTLINED)) {
            continue;
        } else {
            icons.push(icon.name);
        }
    }

    return icons;
}

async function fetchIcon(
    icon,
    fill
) {
    const url = fill ? filledIconName(icon) : outlinedIconName(icon);
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
    }
    const svgContent = await response.text();

    // Turn SVG into white, this is required for uploading
    const $ = cheerio.load(svgContent, { xmlMode: true });

    $('path, circle, rect, polygon, ellipse, line, polyline').attr('fill', '#FFFFFF');
    $('path, circle, rect, polygon, ellipse, line, polyline').attr('stroke', '#FFFFFF');
    
    return Buffer.from($.xml(), 'utf-8');
}

async function getSvgsFromArray(
    icons
) {
    const outlinedPromises = icons.map(icon => 
        fetchIcon(icon, false).then(svg => [icon, svg])
    );

    const filledPromises = icons.map(icon => 
        fetchIcon(icon, true).then(svg => [icon, svg])
    );

    const outlinedResults = await Promise.all(outlinedPromises);
    const filledResults = await Promise.all(filledPromises);

    return [ new Map(outlinedResults), new Map(filledResults) ];
}

async function build() {
    const iconMeta = await fetchIcons();
    const [ outlinedIcons, filledIcons ] = await getSvgsFromArray(iconMeta);

    for (const [ iconName, icon ] of outlinedIcons) {
        await generatePng(icon, iconName, OUTLINED_DIR);
    }

    for (const [ iconName, icon ] of filledIcons) {
        await generatePng(icon, iconName, FILLED_DIR);
    }
}

await build();
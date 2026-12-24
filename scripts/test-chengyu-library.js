#!/usr/bin/env node
/**
 * Validate the Chengyu quiz library used by games.html.
 * Fails when English and Chinese meanings are identical, a story is missing
 * or "无", or a meaning is suspiciously short.
 */
const fs = require('fs');
const path = require('path');

const libraryPath = path.join(__dirname, '../data/chengyu-library.json');
const library = JSON.parse(fs.readFileSync(libraryPath, 'utf8'));
const issues = [];

if (!Array.isArray(library) || library.length < 1000) {
    issues.push(`Library should keep a large set of idioms, found ${Array.isArray(library) ? library.length : typeof library}`);
}

const seen = new Set();
library.forEach((entry, index) => {
    const label = entry && entry.chengyu ? entry.chengyu : `entry ${index}`;
    if (!entry || typeof entry !== 'object') {
        issues.push(`${label}: entry is not an object`);
        return;
    }
    if (!entry.chengyu || entry.chengyu.length !== 4) {
        issues.push(`${label}: chengyu must be four characters`);
    }
    if (seen.has(entry.chengyu)) issues.push(`${label}: duplicate chengyu`);
    seen.add(entry.chengyu);

    const meaning = String(entry.meaning || '').trim();
    const meaningCn = String(entry.meaning_cn || '').trim();
    const story = String(entry.story || '').trim();
    const pinyin = String(entry.pinyin || '').trim();

    if (!meaning || !meaningCn) issues.push(`${label}: missing meaning or meaning_cn`);
    if (meaning === meaningCn) issues.push(`${label}: meaning equals meaning_cn`);
    if (!/[A-Za-z]/.test(meaning)) issues.push(`${label}: English meaning has no Latin letters`);
    if (/[\u4e00-\u9fff]/.test(meaning)) issues.push(`${label}: English meaning still contains Chinese`);
    if (meaningCn.length < 6) issues.push(`${label}: Chinese meaning is suspiciously short (${meaningCn})`);
    if (meaning.length < 6) issues.push(`${label}: English meaning is suspiciously short (${meaning})`);
    if (!story || story === '无') issues.push(`${label}: story is empty or 无`);
    if (!pinyin || pinyin === '—') issues.push(`${label}: missing pinyin`);
});

if (issues.length) {
    console.error(`Chengyu library validation failed with ${issues.length} issue(s):`);
    issues.slice(0, 40).forEach(issue => console.error(`- ${issue}`));
    if (issues.length > 40) console.error(`- ... ${issues.length - 40} more`);
    process.exit(1);
}

console.log(`Chengyu library validation passed for ${library.length} entries.`);

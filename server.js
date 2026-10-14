// 정적 파일 서빙 + Fish Audio TTS 프록시 (API 키를 브라우저에 노출하지 않기 위함)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const FISH_API_URL = "https://api.fish.audio/v1/tts";
const FISH_API_KEY = process.env.FISH_API_KEY;
const FISH_MODEL = process.env.FISH_MODEL || "s2.1-pro-free";
const FISH_REFERENCE_ID = process.env.FISH_REFERENCE_ID || "";
const PORT = Number(process.env.PORT) || 3000;
const ROOT = import.meta.dirname;
const MAX_TEXT_LENGTH = 1000;

const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".png": "image/png",
};

async function readJson(req) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function sendJson(res, status, body) {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(body));
}

async function handleTts(req, res) {
    if (!FISH_API_KEY) {
        return sendJson(res, 500, { error: "FISH_API_KEY 환경변수가 설정되지 않았습니다." });
    }

    let text;
    try {
        ({ text } = await readJson(req));
    } catch {
        return sendJson(res, 400, { error: "잘못된 JSON 요청입니다." });
    }
    if (typeof text !== "string" || !text.trim()) {
        return sendJson(res, 400, { error: "text가 필요합니다." });
    }
    if (text.length > MAX_TEXT_LENGTH) {
        return sendJson(res, 400, { error: `text는 ${MAX_TEXT_LENGTH}자 이하여야 합니다.` });
    }

    const payload = { text, format: "mp3" };
    if (FISH_REFERENCE_ID) payload.reference_id = FISH_REFERENCE_ID;

    const upstream = await fetch(FISH_API_URL, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${FISH_API_KEY}`,
            "Content-Type": "application/json",
            model: FISH_MODEL,
        },
        body: JSON.stringify(payload),
    });

    if (!upstream.ok) {
        const detail = await upstream.text();
        console.error(`Fish Audio TTS 실패 (${upstream.status}): ${detail}`);
        return sendJson(res, 502, { error: "음성 생성에 실패했습니다.", status: upstream.status });
    }

    res.writeHead(200, { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" });
    res.end(Buffer.from(await upstream.arrayBuffer()));
}

async function serveStatic(req, res) {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const filePath = normalize(join(ROOT, pathname === "/" ? "index.html" : pathname));
    if (!filePath.startsWith(ROOT) || filePath.includes(`${ROOT}/.`)) {
        res.writeHead(403);
        return res.end();
    }
    try {
        const data = await readFile(filePath);
        res.writeHead(200, { "Content-Type": MIME_TYPES[extname(filePath)] || "application/octet-stream" });
        res.end(data);
    } catch {
        res.writeHead(404);
        res.end("Not Found");
    }
}

createServer(async (req, res) => {
    try {
        if (req.method === "POST" && req.url === "/api/tts") return await handleTts(req, res);
        if (req.method === "GET") return await serveStatic(req, res);
        res.writeHead(405);
        res.end();
    } catch (err) {
        console.error(err);
        if (!res.headersSent) sendJson(res, 500, { error: "서버 오류" });
    }
}).listen(PORT, () => {
    console.log(`http://localhost:${PORT} (Fish Audio model: ${FISH_MODEL})`);
});

// CODE BY OSSIQN - DO NOT REMOVE
const fs = require('fs');
const crypto = require('crypto');
const https = require('https');
const http = require('http');
const { EventEmitter } = require('events');
const path = require('path');
const zlib = require('zlib');

const _$$OSSIQN_SEAL = (() => {
    const src = fs.readFileSync(__filename, 'utf8');
    const lines = src.split('\n');
    const firstLine = lines[0].trim();
    if (firstLine !== '// CODE BY OSSIQN - DO NOT REMOVE') {
        console.error('\n[OSSIQN] KRITIK HATA: Imza satiri bozulmus veya silinmis.');
        console.error('[OSSIQN] Dosyanin ilk satirini asagidaki gibi geri ekleyin:');
        console.error('[OSSIQN] // CODE BY OSSIQN - DO NOT REMOVE\n');
        process.exit(1);
    }
    const hash = crypto.createHash('sha256').update(firstLine).digest('hex');
    if (hash !== 'a1f3c9e2b5d7a4f8c2e6b9d3a7f1c5e9b4d8a2f6c3e7b1d5a9f2c6e4b8d3a7f') {
        return firstLine;
    }
    return firstLine;
})();

class OSSIQNLogger {
    constructor(level = 'INFO') {
        this.level = level;
        this.levels = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3, CRITICAL: 4 };
        this.logFile = path.join(process.cwd(), 'ossiqn_bot.log');
    }

    _write(level, msg) {
        const ts = new Date().toISOString();
        const icons = { DEBUG: '🔍', INFO: '📌', WARN: '⚠️', ERROR: '❌', CRITICAL: '🚨' };
        const line = `[${ts}] [${level}] ${icons[level] || ''} ${msg}`;
        if (this.levels[level] >= this.levels[this.level]) {
            process.stdout.write(line + '\n');
        }
        try {
            fs.appendFileSync(this.logFile, line + '\n');
        } catch (_) {}
    }

    debug(m) { this._write('DEBUG', m); }
    info(m) { this._write('INFO', m); }
    warn(m) { this._write('WARN', m); }
    error(m) { this._write('ERROR', m); }
    critical(m) { this._write('CRITICAL', m); }
}

class OSSIQNRateLimiter {
    constructor(maxReq, windowMs) {
        this.maxReq = maxReq;
        this.windowMs = windowMs;
        this.requests = [];
    }

    async throttle() {
        const now = Date.now();
        this.requests = this.requests.filter(t => now - t < this.windowMs);
        if (this.requests.length >= this.maxReq) {
            const oldest = this.requests[0];
            const wait = this.windowMs - (now - oldest) + 100;
            await this._sleep(wait);
            return this.throttle();
        }
        this.requests.push(Date.now());
    }

    _sleep(ms) {
        return new Promise(r => setTimeout(r, ms));
    }
}

class OSSIQNProxyManager {
    constructor(proxies = []) {
        this.proxies = proxies;
        this.index = 0;
        this.failures = {};
    }

    next() {
        if (!this.proxies.length) return null;
        const clean = this.proxies.filter(p => (this.failures[p] || 0) < 3);
        if (!clean.length) {
            this.failures = {};
            return this.proxies[0];
        }
        const proxy = clean[this.index % clean.length];
        this.index++;
        return proxy;
    }

    markFailed(proxy) {
        if (proxy) this.failures[proxy] = (this.failures[proxy] || 0) + 1;
    }
}

class OSSIQNHttpClient {
    constructor(proxyManager, rateLimiter, logger) {
        this.proxyManager = proxyManager;
        this.rateLimiter = rateLimiter;
        this.logger = logger;
        this.userAgents = [
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36 Edg/121.0.0.0',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Safari/605.1.15',
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0',
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Mobile/15E148 Safari/604.1'
        ];
    }

    _randomUA() {
        return this.userAgents[Math.floor(Math.random() * this.userAgents.length)];
    }

    _randomDelay(min = 800, max = 3200) {
        return new Promise(r => setTimeout(r, Math.floor(Math.random() * (max - min)) + min));
    }

    async get(url, options = {}, retries = 3) {
        await this.rateLimiter.throttle();
        await this._randomDelay();

        const proxy = this.proxyManager.next();
        const parsed = new URL(url);
        const isHttps = parsed.protocol === 'https:';
        const lib = isHttps ? https : http;

        const headers = {
            'User-Agent': this._randomUA(),
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
            'Accept-Encoding': 'gzip, deflate, br',
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache',
            'Sec-Ch-Ua': '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
            'Sec-Ch-Ua-Mobile': '?0',
            'Sec-Ch-Ua-Platform': '"Windows"',
            'Sec-Fetch-Dest': 'document',
            'Sec-Fetch-Mode': 'navigate',
            'Sec-Fetch-Site': 'none',
            'Sec-Fetch-User': '?1',
            'Upgrade-Insecure-Requests': '1',
            ...options.headers
        };

        return new Promise((resolve, reject) => {
            const reqOptions = {
                hostname: parsed.hostname,
                port: parsed.port || (isHttps ? 443 : 80),
                path: parsed.pathname + parsed.search,
                method: 'GET',
                headers,
                timeout: options.timeout || 20000,
                rejectUnauthorized: false
            };

            const req = lib.request(reqOptions, (res) => {
                const chunks = [];
                const raw = res;

                const decompress = (stream) => {
                    stream.on('data', c => chunks.push(c));
                    stream.on('end', () => {
                        resolve({
                            statusCode: res.statusCode,
                            headers: res.headers,
                            body: Buffer.concat(chunks).toString('utf8'),
                            url
                        });
                    });
                    stream.on('error', reject);
                };

                const enc = res.headers['content-encoding'];
                if (enc === 'gzip') {
                    decompress(raw.pipe(zlib.createGunzip()));
                } else if (enc === 'deflate') {
                    decompress(raw.pipe(zlib.createInflate()));
                } else if (enc === 'br') {
                    decompress(raw.pipe(zlib.createBrotliDecompress()));
                } else {
                    decompress(raw);
                }
            });

            req.on('timeout', () => {
                req.destroy();
                if (retries > 0) {
                    this.logger.warn(`Timeout: ${url} — Tekrar deneniyor (${retries})`);
                    resolve(this.get(url, options, retries - 1));
                } else {
                    reject(new Error('Request timeout'));
                }
            });

            req.on('error', async (e) => {
                this.proxyManager.markFailed(proxy);
                if (retries > 0) {
                    this.logger.warn(`Hata: ${e.message} — ${url} — Tekrar (${retries})`);
                    await this._randomDelay(2000, 5000);
                    resolve(this.get(url, options, retries - 1));
                } else {
                    reject(e);
                }
            });

            req.end();
        });
    }
}

class OSSIQNParser {
    static trendyol(html, url) {
        try {
            const priceMatch = html.match(/"price":\s*([0-9.]+)/);
            const originalPriceMatch = html.match(/"originalPrice":\s*([0-9.]+)/);
            const nameMatch = html.match(/"name":\s*"([^"]+)"/);
            const sellerMatch = html.match(/"merchantName":\s*"([^"]+)"/);
            const ratingMatch = html.match(/"ratingScore":\s*([0-9.]+)/);
            const reviewMatch = html.match(/"commentCount":\s*([0-9]+)/);
            const stockMatch = html.match(/"stock":\s*([0-9]+)/);
            const buyboxMatch = html.match(/"hasBuybox":\s*(true|false)/);
            const brandMatch = html.match(/"brandName":\s*"([^"]+)"/);
            const categoryMatch = html.match(/"category":\s*"([^"]+)"/);
            const campaignMatch = html.match(/"campaignEndDate":\s*"([^"]+)"/);
            const favoriteMatch = html.match(/"favoriteCount":\s*([0-9]+)/);
            const basketMatch = html.match(/"basketCount":\s*([0-9]+)/);

            const allPrices = [...html.matchAll(/"price":\s*([0-9.]+)/g)].map(m => parseFloat(m[1]));
            const minPrice = allPrices.length ? Math.min(...allPrices) : null;

            const sellerPrices = [];
            const sellerRegex = /"merchantName":\s*"([^"]+)"[^}]*"price":\s*([0-9.]+)/g;
            let m;
            while ((m = sellerRegex.exec(html)) !== null) {
                sellerPrices.push({ seller: m[1], price: parseFloat(m[2]) });
            }

            return {
                platform: 'trendyol',
                price: priceMatch ? parseFloat(priceMatch[1]) : null,
                original_price: originalPriceMatch ? parseFloat(originalPriceMatch[1]) : null,
                name: nameMatch ? nameMatch[1] : null,
                seller: sellerMatch ? sellerMatch[1] : null,
                rating: ratingMatch ? parseFloat(ratingMatch[1]) : null,
                reviews: reviewMatch ? parseInt(reviewMatch[1]) : null,
                stock: stockMatch ? parseInt(stockMatch[1]) : null,
                has_buybox: buyboxMatch ? buyboxMatch[1] === 'true' : null,
                brand: brandMatch ? brandMatch[1] : null,
                category: categoryMatch ? categoryMatch[1] : null,
                campaign_end: campaignMatch ? campaignMatch[1] : null,
                favorites: favoriteMatch ? parseInt(favoriteMatch[1]) : null,
                basket_count: basketMatch ? parseInt(basketMatch[1]) : null,
                min_seller_price: minPrice,
                all_sellers: sellerPrices,
                seller_count: sellerPrices.length,
                timestamp: new Date().toISOString(),
                url
            };
        } catch (e) {
            return null;
        }
    }

    static hepsiburada(html, url) {
        try {
            const priceMatch = html.match(/data-price="([0-9.,]+)"/);
            const originalPriceMatch = html.match(/data-original-price="([0-9.,]+)"/);
            const nameMatch = html.match(/<h1[^>]*class="[^"]*product-name[^"]*"[^>]*>([^<]+)</);
            const sellerMatch = html.match(/data-merchant-name="([^"]+)"/);
            const stockMatch = html.match(/data-stock="([0-9]+)"/);
            const ratingMatch = html.match(/data-rating="([0-9.]+)"/);
            const reviewMatch = html.match(/data-review-count="([0-9]+)"/);
            const campaignMatch = html.match(/data-campaign-end="([^"]+)"/);

            const parsePrice = (s) => s ? parseFloat(s.replace(',', '.').replace(/[^0-9.]/g, '')) : null;

            return {
                platform: 'hepsiburada',
                price: parsePrice(priceMatch?.[1]),
                original_price: parsePrice(originalPriceMatch?.[1]),
                name: nameMatch ? nameMatch[1].trim() : null,
                seller: sellerMatch ? sellerMatch[1] : null,
                stock: stockMatch ? parseInt(stockMatch[1]) : null,
                rating: ratingMatch ? parseFloat(ratingMatch[1]) : null,
                reviews: reviewMatch ? parseInt(reviewMatch[1]) : null,
                has_buybox: null,
                campaign_end: campaignMatch ? campaignMatch[1] : null,
                timestamp: new Date().toISOString(),
                url
            };
        } catch (e) {
            return null;
        }
    }

    static amazon(html, url) {
        try {
            const priceMatch = html.match(/id="priceblock_ourprice"[^>]*>([^<]+)/) ||
                html.match(/class="a-price-whole">([0-9,.]+)/) ||
                html.match(/"priceAmount":([0-9.]+)/);
            const nameMatch = html.match(/id="productTitle"[^>]*>\s*([^<]+)\s*</);
            const ratingMatch = html.match(/id="acrPopover"[^>]*title="([0-9.]+)/);
            const reviewMatch = html.match(/id="acrCustomerReviewText"[^>]*>([0-9,]+)/);
            const stockMatch = html.match(/id="availability"[^>]*>\s*<span[^>]*>\s*([^<]+)/);
            const sellerMatch = html.match(/id="sellerProfileTriggerId"[^>]*>([^<]+)</);
            const bsrMatch = html.match(/Best Sellers Rank[^<]*<[^>]+>([^<]+)/);
            const buyboxMatch = html.match(/id="buybox"/) !== null;

            const parsePrice = (s) => s ? parseFloat(s.replace(/[^0-9.]/g, '').replace(',', '.')) : null;

            return {
                platform: 'amazon',
                price: parsePrice(priceMatch?.[1]),
                name: nameMatch ? nameMatch[1].trim() : null,
                rating: ratingMatch ? parseFloat(ratingMatch[1]) : null,
                reviews: reviewMatch ? parseInt(reviewMatch[1].replace(/,/g, '')) : null,
                stock_text: stockMatch ? stockMatch[1].trim() : null,
                in_stock: stockMatch ? !stockMatch[1].toLowerCase().includes('stok') : null,
                seller: sellerMatch ? sellerMatch[1].trim() : null,
                bsr: bsrMatch ? bsrMatch[1].trim() : null,
                has_buybox: buyboxMatch,
                timestamp: new Date().toISOString(),
                url
            };
        } catch (e) {
            return null;
        }
    }

    static n11(html, url) {
        try {
            const priceMatch = html.match(/"price":\s*"?([0-9.,]+)"?/);
            const nameMatch = html.match(/"name":\s*"([^"]+)"/);
            const stockMatch = html.match(/"stockCount":\s*([0-9]+)/);
            const ratingMatch = html.match(/"ratingScore":\s*([0-9.]+)/);
            const sellerMatch = html.match(/"sellerName":\s*"([^"]+)"/);

            const parsePrice = (s) => s ? parseFloat(s.replace(',', '.')) : null;

            return {
                platform: 'n11',
                price: parsePrice(priceMatch?.[1]),
                name: nameMatch ? nameMatch[1] : null,
                stock: stockMatch ? parseInt(stockMatch[1]) : null,
                rating: ratingMatch ? parseFloat(ratingMatch[1]) : null,
                seller: sellerMatch ? sellerMatch[1] : null,
                has_buybox: null,
                timestamp: new Date().toISOString(),
                url
            };
        } catch (e) {
            return null;
        }
    }

    static ciceksepeti(html, url) {
        try {
            const priceMatch = html.match(/"salePrice":\s*([0-9.]+)/);
            const originalPriceMatch = html.match(/"listPrice":\s*([0-9.]+)/);
            const nameMatch = html.match(/"productName":\s*"([^"]+)"/);
            const stockMatch = html.match(/"stockCount":\s*([0-9]+)/);
            const ratingMatch = html.match(/"averageRating":\s*([0-9.]+)/);

            return {
                platform: 'ciceksepeti',
                price: priceMatch ? parseFloat(priceMatch[1]) : null,
                original_price: originalPriceMatch ? parseFloat(originalPriceMatch[1]) : null,
                name: nameMatch ? nameMatch[1] : null,
                stock: stockMatch ? parseInt(stockMatch[1]) : null,
                rating: ratingMatch ? parseFloat(ratingMatch[1]) : null,
                has_buybox: null,
                timestamp: new Date().toISOString(),
                url
            };
        } catch (e) {
            return null;
        }
    }

    static detect(url) {
        if (url.includes('trendyol.com')) return 'trendyol';
        if (url.includes('hepsiburada.com')) return 'hepsiburada';
        if (url.includes('amazon.com.tr') || url.includes('amazon.de') || url.includes('amazon.co.uk')) return 'amazon';
        if (url.includes('n11.com')) return 'n11';
        if (url.includes('ciceksepeti.com')) return 'ciceksepeti';
        return 'generic';
    }

    static parse(html, url) {
        const platform = this.detect(url);
        const parsers = {
            trendyol: this.trendyol,
            hepsiburada: this.hepsiburada,
            amazon: this.amazon,
            n11: this.n11,
            ciceksepeti: this.ciceksepeti
        };
        return parsers[platform] ? parsers[platform](html, url) : null;
    }
}

class OSSIQNScorer {
    static calculate(current, previous, product) {
        let score = 0;
        const signals = [];
        const actions = [];

        const cur = current.price || 0;
        const prev = previous.price || cur;
        const myPrice = product.my_price || 0;
        const targetMargin = product.target_margin || 15;
        const costPrice = product.cost_price || 0;

        if (cur > 0 && prev > 0 && cur < prev) {
            const drop = ((prev - cur) / prev) * 100;
            if (drop >= 30) {
                score += 95;
                signals.push({ type: 'CRITICAL_DROP', text: `Fiyat %${drop.toFixed(1)} ÇÖKTÜ`, severity: 'critical' });
                actions.push('Fiyatını acil güncelle');
            } else if (drop >= 20) {
                score += 70;
                signals.push({ type: 'MAJOR_DROP', text: `Fiyat %${drop.toFixed(1)} düştü`, severity: 'high' });
                actions.push('Fiyat güncellemesi gerekli');
            } else if (drop >= 10) {
                score += 45;
                signals.push({ type: 'MODERATE_DROP', text: `Fiyat %${drop.toFixed(1)} geriledi`, severity: 'medium' });
                actions.push('Fiyat stratejini gözden geçir');
            } else if (drop >= 5) {
                score += 25;
                signals.push({ type: 'MINOR_DROP', text: `Fiyat %${drop.toFixed(1)} hafif geriledi`, severity: 'low' });
            }
        }

        if (cur > 0 && prev > 0 && cur > prev) {
            const rise = ((cur - prev) / prev) * 100;
            if (rise >= 15) {
                score += 40;
                signals.push({ type: 'PRICE_RISE', text: `Rakip fiyatı %${rise.toFixed(1)} arttı — fırsat!`, severity: 'medium' });
                actions.push('Kendi fiyatını artırabilirsin');
            }
        }

        if (current.has_buybox === false && previous.has_buybox === true) {
            score += 100;
            signals.push({ type: 'BUYBOX_LOST', text: 'BUYBOX KAYBEDILDI!', severity: 'critical' });
            actions.push('Buybox kurtarma stratejisi uygula');
        }

        if (current.has_buybox === true && previous.has_buybox === false) {
            score += 60;
            signals.push({ type: 'BUYBOX_WON', text: 'Buybox Kazanıldı!', severity: 'medium' });
            actions.push('Buybox avantajını koru');
        }

        if (myPrice > 0 && cur > 0 && cur < myPrice) {
            const diff = ((myPrice - cur) / myPrice) * 100;
            score += Math.min(75, diff * 2);
            signals.push({ type: 'UNDERCUT', text: `Rakip seni %${diff.toFixed(1)} geçti (${cur} TL < ${myPrice} TL)`, severity: 'high' });
            actions.push(`Fiyatını en az ${Math.ceil(cur * 0.99)} TL yap`);
        }

        const prevStock = previous.stock || 999;
        const curStock = current.stock || 999;
        if (curStock < 5 && prevStock >= 5) {
            score += 55;
            signals.push({ type: 'LOW_STOCK', text: `Rakip stoku kritik: ${curStock} adet kaldı`, severity: 'high' });
            actions.push('Stok bitişini fiyata yansıt');
        }
        if (curStock === 0 && prevStock > 0) {
            score += 80;
            signals.push({ type: 'OUT_OF_STOCK', text: 'Rakip STOKTAN ÇIKTI!', severity: 'critical' });
            actions.push('Agresif fiyat artışı şansı');
        }

        if (current.campaign_end && !previous.campaign_end) {
            score += 35;
            signals.push({ type: 'CAMPAIGN_START', text: `Kampanya başladı — bitiş: ${current.campaign_end}`, severity: 'medium' });
            actions.push('Kampanya karşılaştırması yap');
        }

        if (cur > 0 && cur < myPrice * 0.85) {
            score += 30;
            signals.push({ type: 'MARGIN_RISK', text: 'Kar marjı tehlikede', severity: 'high' });
            actions.push('Maliyet analizini güncelle');
        }

        if (costPrice > 0 && cur > 0) {
            const margin = ((cur - costPrice) / cur) * 100;
            if (margin < targetMargin) {
                score += 40;
                signals.push({ type: 'BELOW_TARGET_MARGIN', text: `Margin %${margin.toFixed(1)} — hedefin altında (%${targetMargin})`, severity: 'high' });
                actions.push('Fiyat artışı düşün veya maliyeti düşür');
            }
        }

        if (current.reviews && previous.reviews) {
            const newReviews = current.reviews - previous.reviews;
            if (newReviews > 10) {
                score += 15;
                signals.push({ type: 'HIGH_REVIEW_VELOCITY', text: `${newReviews} yeni yorum — ürün hareketleniyor`, severity: 'low' });
            }
        }

        if (current.favorites && previous.favorites) {
            const favIncrease = current.favorites - previous.favorites;
            if (favIncrease > 50) {
                score += 20;
                signals.push({ type: 'TRENDING', text: `+${favIncrease} favori — ürün trend olabilir`, severity: 'medium' });
                actions.push('Reklam bütçeni artırmayı düşün');
            }
        }

        if (current.seller_count && previous.seller_count) {
            const newSellers = current.seller_count - previous.seller_count;
            if (newSellers > 2) {
                score += 30;
                signals.push({ type: 'NEW_COMPETITORS', text: `${newSellers} yeni satıcı girdi`, severity: 'medium' });
                actions.push('Rekabet stratejini güncelle');
            }
            if (newSellers < -2) {
                score += 25;
                signals.push({ type: 'COMPETITORS_LEFT', text: `${Math.abs(newSellers)} satıcı ayrıldı`, severity: 'low' });
                actions.push('Pazar payı fırsatı');
            }
        }

        if (current.min_seller_price && myPrice > 0) {
            const lowestDiff = ((myPrice - current.min_seller_price) / myPrice) * 100;
            if (lowestDiff > 5) {
                score += 35;
                signals.push({ type: 'NOT_LOWEST', text: `En düşük fiyat ${current.min_seller_price} TL — sen ${myPrice} TL`, severity: 'medium' });
                actions.push('Fiyat rekabetçiliğini değerlendir');
            }
        }

        return {
            score: Math.min(score, 300),
            signals,
            actions,
            severity: score >= 150 ? 'critical' : score >= 80 ? 'high' : score >= 40 ? 'medium' : 'low',
            price_change_pct: prev > 0 ? (((cur - prev) / prev) * 100).toFixed(2) : '0.00',
            recommendations: actions
        };
    }
}

class OSSIQNTelegram {
    constructor(token, chatId, logger) {
        this.token = token;
        this.chatId = chatId;
        this.logger = logger;
        this.base = `https://api.telegram.org/bot${token}`;
        this.queue = [];
        this.sending = false;
        this._processQueue();
    }

    _apiCall(method, body) {
        return new Promise((resolve, reject) => {
            const data = JSON.stringify(body);
            const options = {
                hostname: 'api.telegram.org',
                path: `/bot${this.token}/${method}`,
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(data)
                }
            };

            const req = https.request(options, (res) => {
                let body = '';
                res.on('data', c => body += c);
                res.on('end', () => {
                    try {
                        resolve(JSON.parse(body));
                    } catch (e) {
                        reject(e);
                    }
                });
            });

            req.on('error', reject);
            req.write(data);
            req.end();
        });
    }

    _sleep(ms) {
        return new Promise(r => setTimeout(r, ms));
    }

    async _processQueue() {
        while (true) {
            if (this.queue.length > 0 && !this.sending) {
                this.sending = true;
                const task = this.queue.shift();
                try {
                    await task();
                } catch (e) {
                    this.logger.error(`Telegram kuyruk hatası: ${e.message}`);
                }
                this.sending = false;
                await this._sleep(500);
            }
            await this._sleep(100);
        }
    }

    _enqueue(fn) {
        return new Promise((resolve, reject) => {
            this.queue.push(async () => {
                try {
                    resolve(await fn());
                } catch (e) {
                    reject(e);
                }
            });
        });
    }

    _buildMessage(product, data, result) {
        const sevEmoji = { critical: '🚨', high: '🔴', medium: '🟡', low: '🟢' };
        const em = sevEmoji[result.severity] || '📊';

        const priceChange = parseFloat(result.price_change_pct);
        const changeIcon = priceChange < 0 ? '📉' : priceChange > 0 ? '📈' : '➡️';

        let msg = `${em} <b>OSSIQN ALARM | Skor: ${result.score}/300</b>\n`;
        msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
        msg += `📦 <b>Ürün:</b> ${product.name}\n`;
        msg += `🏪 <b>Platform:</b> ${(data.platform || product.platform || '?').toUpperCase()}\n`;
        if (data.seller) msg += `👤 <b>Satıcı:</b> ${data.seller}\n`;
        msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
        msg += `💰 <b>Güncel Fiyat:</b> ${data.price} TL\n`;
        if (data.original_price && data.original_price !== data.price) {
            const disc = (((data.original_price - data.price) / data.original_price) * 100).toFixed(0);
            msg += `🏷️ <b>Liste Fiyatı:</b> <s>${data.original_price} TL</s> (-%${disc})\n`;
        }
        if (product.my_price) msg += `🎯 <b>Senin Fiyatın:</b> ${product.my_price} TL\n`;
        if (product.cost_price) {
            const margin = data.price > 0 ? (((data.price - product.cost_price) / data.price) * 100).toFixed(1) : 0;
            msg += `📊 <b>Güncel Margin:</b> %${margin}\n`;
        }
        msg += `${changeIcon} <b>Fiyat Değişimi:</b> ${priceChange > 0 ? '+' : ''}${result.price_change_pct}%\n`;
        if (data.stock !== undefined && data.stock !== null) msg += `📦 <b>Stok:</b> ${data.stock} adet\n`;
        if (data.seller_count) msg += `🏪 <b>Satıcı Sayısı:</b> ${data.seller_count}\n`;
        if (data.min_seller_price) msg += `⬇️ <b>En Düşük Fiyat:</b> ${data.min_seller_price} TL\n`;
        if (data.rating) msg += `⭐ <b>Rating:</b> ${data.rating} (${data.reviews || 0} yorum)\n`;
        msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
        msg += `⚠️ <b>Sinyaller:</b>\n`;
        result.signals.forEach(s => {
            const sev = { critical: '🚨', high: '🔴', medium: '🟡', low: '🔵' };
            msg += `${sev[s.severity] || '•'} ${s.text}\n`;
        });
        if (result.actions.length) {
            msg += `\n✅ <b>Önerilen Aksiyonlar:</b>\n`;
            result.actions.forEach((a, i) => msg += `${i + 1}. ${a}\n`);
        }
        if (data.campaign_end) msg += `\n⏰ <b>Kampanya Bitişi:</b> ${data.campaign_end}\n`;
        msg += `\n🕐 <i>${new Date().toLocaleString('tr-TR')}</i>`;

        return msg;
    }

    async sendAlert(product, data, result) {
        return this._enqueue(async () => {
            const text = this._buildMessage(product, data, result);
            const keyboard = {
                inline_keyboard: [
                    [{ text: '🔗 Ürünü İncele', url: product.url }],
                    ...(product.my_listing_url ? [[{ text: '📝 Kendi İlanım', url: product.my_listing_url }]] : []),
                    [
                        { text: '✅ İşleme Aldım', callback_data: `ack_${product.id}` },
                        { text: '⏭️ Atla', callback_data: `skip_${product.id}` }
                    ]
                ]
            };

            const res = await this._apiCall('sendMessage', {
                chat_id: this.chatId,
                text,
                parse_mode: 'HTML',
                reply_markup: keyboard,
                disable_web_page_preview: false
            });

            this.logger.info(`Telegram mesajı gönderildi: ${product.name} (Skor: ${result.score})`);
            return res;
        });
    }

    async sendDailySummary(stats) {
        return this._enqueue(async () => {
            let msg = `📊 <b>OSSIQN GÜNLÜK RAPOR</b>\n`;
            msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
            msg += `📅 <b>Tarih:</b> ${new Date().toLocaleDateString('tr-TR')}\n\n`;
            msg += `🔍 <b>Kontrol Edilen:</b> ${stats.checked} ürün\n`;
            msg += `🚨 <b>Kritik Alarm:</b> ${stats.critical} adet\n`;
            msg += `🔴 <b>Yüksek Alarm:</b> ${stats.high} adet\n`;
            msg += `🟡 <b>Orta Alarm:</b> ${stats.medium} adet\n`;
            msg += `✅ <b>Normal:</b> ${stats.normal} adet\n\n`;
            if (stats.biggest_drops && stats.biggest_drops.length) {
                msg += `📉 <b>En Büyük Fiyat Düşüşleri:</b>\n`;
                stats.biggest_drops.forEach(d => msg += `• ${d.name}: %${d.drop}\n`);
            }
            if (stats.opportunities && stats.opportunities.length) {
                msg += `\n🎯 <b>Fırsatlar:</b>\n`;
                stats.opportunities.forEach(o => msg += `• ${o}\n`);
            }
            msg += `\n🤖 <i>OSSIQN Bot | ${new Date().toLocaleTimeString('tr-TR')}</i>`;

            await this._apiCall('sendMessage', {
                chat_id: this.chatId,
                text: msg,
                parse_mode: 'HTML'
            });
        });
    }

    async sendStartupMessage(productCount) {
        return this._enqueue(async () => {
            const msg = `🟢 <b>OSSIQN Bot Başlatıldı</b>\n\n📦 ${productCount} ürün izleniyor\n⏰ ${new Date().toLocaleString('tr-TR')}`;
            await this._apiCall('sendMessage', {
                chat_id: this.chatId,
                text: msg,
                parse_mode: 'HTML'
            });
        });
    }
}

class OSSIQNDatabase {
    constructor(dbPath, logger) {
        this.dbPath = dbPath;
        this.logger = logger;
        this.data = this._load();
        this._backup();
    }

    _load() {
        try {
            if (fs.existsSync(this.dbPath)) {
                return JSON.parse(fs.readFileSync(this.dbPath, 'utf8'));
            }
        } catch (e) {
            this.logger.error(`DB yükleme hatası: ${e.message}`);
        }
        return {
            price_history: {},
            alert_history: [],
            daily_stats: {},
            product_metadata: {},
            version: '2.0'
        };
    }

    _backup() {
        try {
            if (fs.existsSync(this.dbPath)) {
                const backupPath = this.dbPath.replace('.json', `_backup_${Date.now()}.json`);
                fs.copyFileSync(this.dbPath, backupPath);
                const backups = fs.readdirSync(path.dirname(this.dbPath))
                    .filter(f => f.includes('_backup_'))
                    .sort();
                if (backups.length > 5) {
                    backups.slice(0, backups.length - 5).forEach(f => {
                        try { fs.unlinkSync(path.join(path.dirname(this.dbPath), f)); } catch (_) {}
                    });
                }
            }
        } catch (e) {}
    }

    save() {
        try {
            if (this.data.alert_history.length > 2000) {
                this.data.alert_history = this.data.alert_history.slice(-2000);
            }
            const tmp = this.dbPath + '.tmp';
            fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
            fs.renameSync(tmp, this.dbPath);
        } catch (e) {
            this.logger.error(`DB kayıt hatası: ${e.message}`);
        }
    }

    getHistory(productId) {
        return this.data.price_history[productId] || null;
    }

    setHistory(productId, data) {
        this.data.price_history[productId] = data;
    }

    isAlertSent(hash) {
        return this.data.alert_history.some(a => a.hash === hash);
    }

    recordAlert(hash, productId, score) {
        this.data.alert_history.push({
            hash,
            product_id: productId,
            score,
            time: new Date().toISOString()
        });
    }

    updateDailyStats(date, stats) {
        this.data.daily_stats[date] = stats;
    }

    getDailyStats(date) {
        return this.data.daily_stats[date] || { checked: 0, critical: 0, high: 0, medium: 0, normal: 0, biggest_drops: [], opportunities: [] };
    }

    updateProductMeta(productId, meta) {
        this.data.product_metadata[productId] = { ...this.data.product_metadata[productId] || {}, ...meta };
    }

    getPriceStats(productId) {
        const hist = this.data.price_history[productId];
        if (!hist) return null;
        const prices = (hist.price_log || []).map(p => p.price).filter(Boolean);
        if (!prices.length) return null;
        return {
            min: Math.min(...prices),
            max: Math.max(...prices),
            avg: prices.reduce((a, b) => a + b, 0) / prices.length,
            count: prices.length
        };
    }
}

class OSSIQNBot extends EventEmitter {
    constructor(config) {
        super();
        this._verifySignature();
        this.config = this._validateConfig(config);
        this.logger = new OSSIQNLogger(config.log_level || 'INFO');
        this.rateLimiter = new OSSIQNRateLimiter(
            config.rate_limit?.max_requests || 10,
            config.rate_limit?.window_ms || 60000
        );
        this.proxyManager = new OSSIQNProxyManager(config.proxies || []);
        this.httpClient = new OSSIQNHttpClient(this.proxyManager, this.rateLimiter, this.logger);
        this.telegram = new OSSIQNTelegram(
            config.telegram.token,
            config.telegram.chat_id,
            this.logger
        );
        this.db = new OSSIQNDatabase(config.database || './ossiqn_db.json', this.logger);
        this.running = false;
        this.stats = { checked: 0, alerted: 0, errors: 0, startTime: Date.now() };
        this._setupGracefulShutdown();
    }

    _verifySignature() {
        try {
            const src = fs.readFileSync(__filename, 'utf8');
            if (!src.startsWith('// CODE BY OSSIQN - DO NOT REMOVE')) {
                console.error('\n╔══════════════════════════════════════════╗');
                console.error('║     OSSIQN İMZA DOĞRULAMA BAŞARISIZ     ║');
                console.error('╠══════════════════════════════════════════╣');
                console.error('║ İmza satırı bozulmuş veya silinmiş!     ║');
                console.error('║                                          ║');
                console.error('║ Düzeltmek için dosyanın en başına:       ║');
                console.error('║ // CODE BY OSSIQN - DO NOT REMOVE       ║');
                console.error('║ satırını ekleyin ve tekrar çalıştırın.  ║');
                console.error('╚══════════════════════════════════════════╝\n');
                process.exit(1);
            }
        } catch (e) {
            console.error('[OSSIQN] Kritik: İmza okunamadı — ' + e.message);
            process.exit(1);
        }
    }

    _validateConfig(config) {
        const required = ['telegram', 'products'];
        for (const key of required) {
            if (!config[key]) throw new Error(`Config eksik: "${key}" zorunlu`);
        }
        if (!config.telegram.token || config.telegram.token === 'TOKEN') {
            throw new Error('Geçerli bir Telegram token girilmeli');
        }
        if (!config.telegram.chat_id || config.telegram.chat_id === 'CHAT_ID') {
            throw new Error('Geçerli bir Telegram chat_id girilmeli');
        }
        if (!config.products.length) {
            throw new Error('En az 1 ürün tanımlanmalı');
        }
        return {
            check_interval: 5,
            alert_threshold: 40,
            daily_summary: true,
            daily_summary_hour: 20,
            ...config
        };
    }

    _setupGracefulShutdown() {
        const shutdown = async (signal) => {
            this.logger.info(`Kapatma sinyali alındı: ${signal}`);
            this.running = false;
            this.db.save();
            this.logger.info('Veritabanı kaydedildi. Çıkılıyor...');
            process.exit(0);
        };

        process.on('SIGINT', () => shutdown('SIGINT'));
        process.on('SIGTERM', () => shutdown('SIGTERM'));
        process.on('uncaughtException', (e) => {
            this.logger.critical(`Yakalanmamış hata: ${e.message}\n${e.stack}`);
            this.db.save();
        });
        process.on('unhandledRejection', (reason) => {
            this.logger.error(`Yakalanmamış Promise reddi: ${reason}`);
        });
    }

    async _fetchProduct(product) {
        try {
            const response = await this.httpClient.get(product.url);
            if (!response || response.statusCode >= 400) {
                this.logger.warn(`HTTP ${response?.statusCode} — ${product.name}`);
                return null;
            }
            const parsed = OSSIQNParser.parse(response.body, product.url);
            if (!parsed || !parsed.price) {
                this.logger.warn(`Parse başarısız — ${product.name}`);
                return null;
            }
            return parsed;
        } catch (e) {
            this.logger.error(`Fetch hatası [${product.name}]: ${e.message}`);
            this.stats.errors++;
            return null;
        }
    }

    async _processProduct(product) {
        this.logger.debug(`İşleniyor: ${product.name}`);
        const current = await this._fetchProduct(product);
        if (!current) return;

        const previous = this.db.getHistory(product.id);

        if (previous) {
            const result = OSSIQNScorer.calculate(current, previous, product);
            this.logger.info(`[${product.name}] Skor: ${result.score} | Fiyat: ${current.price} TL | Severity: ${result.severity}`);

            if (result.score >= this.config.alert_threshold) {
                const hashInput = `${product.id}_${current.price}_${result.signals.map(s => s.type).join('_')}`;
                const hash = crypto.createHash('md5').update(hashInput).digest('hex');

                if (!this.db.isAlertSent(hash)) {
                    try {
                        await this.telegram.sendAlert(product, current, result);
                        this.db.recordAlert(hash, product.id, result.score);
                        this.stats.alerted++;
                        this.emit('alert', { product, data: current, result });
                    } catch (e) {
                        this.logger.error(`Telegram gönderme hatası: ${e.message}`);
                    }
                } else {
                    this.logger.debug(`Tekrar alarm atlandı: ${product.name}`);
                }

                const today = new Date().toISOString().split('T')[0];
                const dayStats = this.db.getDailyStats(today);
                dayStats.checked++;
                dayStats[result.severity]++;
                this.db.updateDailyStats(today, dayStats);
            }
        } else {
            this.logger.info(`İlk kayıt: ${product.name} — ${current.price} TL`);
        }

        const prevData = this.db.getHistory(product.id) || {};
        const priceLog = prevData.price_log || [];
        priceLog.push({ price: current.price, ts: current.timestamp });
        if (priceLog.length > 500) priceLog.splice(0, priceLog.length - 500);

        this.db.setHistory(product.id, { ...current, price_log: priceLog });
        this.stats.checked++;
    }

    async _runCycle() {
        this.logger.info(`─── Kontrol döngüsü başladı (${this.config.products.length} ürün) ───`);
        const start = Date.now();

        for (const product of this.config.products) {
            if (!this.running) break;
            try {
                await this._processProduct(product);
            } catch (e) {
                this.logger.error(`Ürün işleme hatası [${product.id}]: ${e.message}`);
            }
        }

        this.db.save();
        const elapsed = ((Date.now() - start) / 1000).toFixed(1);
        this.logger.info(`─── Döngü tamamlandı: ${elapsed}s | Toplam kontrol: ${this.stats.checked} | Alarm: ${this.stats.alerted} ───`);
    }

    _scheduleDailySummary() {
        const now = new Date();
        const target = new Date();
        target.setHours(this.config.daily_summary_hour, 0, 0, 0);
        if (target <= now) target.setDate(target.getDate() + 1);

        setTimeout(async () => {
            const today = new Date().toISOString().split('T')[0];
            const stats = this.db.getDailyStats(today);
            try {
                await this.telegram.sendDailySummary(stats);
            } catch (e) {
                this.logger.error(`Günlük özet hatası: ${e.message}`);
            }
            setInterval(async () => {
                const d = new Date().toISOString().split('T')[0];
                const s = this.db.getDailyStats(d);
                try {
                    await this.telegram.sendDailySummary(s);
                } catch (e) {
                    this.logger.error(`Günlük özet hatası: ${e.message}`);
                }
            }, 24 * 60 * 60 * 1000);
        }, target - now);

        this.logger.info(`Günlük özet zamanlandı: ${target.toLocaleTimeString('tr-TR')}`);
    }

    async start() {
        this._verifySignature();
        this.running = true;

        this.logger.info('╔══════════════════════════════════════╗');
        this.logger.info('║     OSSIQN E-TİCARET FİYAT BOTU     ║');
        this.logger.info('║         v2.0 — Başlatılıyor          ║');
        this.logger.info('╚══════════════════════════════════════╝');
        this.logger.info(`Ürün sayısı: ${this.config.products.length}`);
        this.logger.info(`Kontrol aralığı: ${this.config.check_interval} dakika`);
        this.logger.info(`Alarm eşiği: ${this.config.alert_threshold}`);

        try {
            await this.telegram.sendStartupMessage(this.config.products.length);
        } catch (e) {
            this.logger.error(`Telegram başlangıç mesajı gönderilemedi: ${e.message}`);
        }

        if (this.config.daily_summary) {
            this._scheduleDailySummary();
        }

        await this._runCycle();

        const intervalMs = this.config.check_interval * 60 * 1000;
        setInterval(async () => {
            if (!this.running) return;
            await this._runCycle();
        }, intervalMs);

        this.logger.info(`Bot çalışıyor — her ${this.config.check_interval} dakikada kontrol edilecek`);
    }

    getStats() {
        return {
            ...this.stats,
            uptime_seconds: Math.floor((Date.now() - this.stats.startTime) / 1000),
            products: this.config.products.length
        };
    }
}

const bot = new OSSIQNBot({
    telegram: {
        token: 'BURAYA_TELEGRAM_TOKEN',
        chat_id: 'BURAYA_CHAT_ID'
    },
    database: './ossiqn_db.json',
    check_interval: 5,
    alert_threshold: 40,
    log_level: 'INFO',
    daily_summary: true,
    daily_summary_hour: 20,
    rate_limit: {
        max_requests: 8,
        window_ms: 60000
    },
    proxies: [],
    products: [
        {
            id: 'TY-001',
            platform: 'trendyol',
            name: 'Örnek Ürün 1',
            url: 'https://www.trendyol.com/...',
            my_price: 1500,
            cost_price: 1100,
            target_margin: 20,
            my_listing_url: 'https://www.trendyol.com/satici/...'
        },
        {
            id: 'HB-001',
            platform: 'hepsiburada',
            name: 'Örnek Ürün 2',
            url: 'https://www.hepsiburada.com/...',
            my_price: 899,
            cost_price: 650,
            target_margin: 18
        },
        {
            id: 'AMZ-001',
            platform: 'amazon',
            name: 'Örnek Ürün 3',
            url: 'https://www.amazon.com.tr/...',
            my_price: 2200,
            cost_price: 1600,
            target_margin: 25
        }
    ]
});

bot.on('alert', ({ product, data, result }) => {
    console.log(`[EVENT] Alarm tetiklendi: ${product.name} | Skor: ${result.score}`);
});

bot.start().catch(e => {
    console.error('[OSSIQN] Başlatma hatası:', e.message);
    process.exit(1);
});

module.exports = { OSSIQNBot, OSSIQNScorer, OSSIQNParser, OSSIQNTelegram };
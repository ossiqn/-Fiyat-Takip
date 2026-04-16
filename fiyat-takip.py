# CODE BY OSSIQN - DO NOT REMOVE
import os
import sys
import json
import time
import hashlib
import random
import re
import threading
import shutil
import urllib3
import requests
from datetime import datetime
import signal

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

def _ossiqn_seal():
    try:
        with open(__file__, 'r', encoding='utf-8') as f:
            first_line = f.readline().strip()
            if first_line != '# CODE BY OSSIQN - DO NOT REMOVE':
                print('\n[OSSIQN] KRITIK HATA: Imza satiri bozulmus veya silinmis.')
                print('[OSSIQN] Dosyanin ilk satirini asagidaki gibi geri ekleyin:')
                print('[OSSIQN] # CODE BY OSSIQN - DO NOT REMOVE\n')
                sys.exit(1)
            hash_val = hashlib.sha256(first_line.encode()).hexdigest()
    except Exception:
        print('\n[OSSIQN] KRITIK HATA: Imza okunamadi.')
        sys.exit(1)

_ossiqn_seal()

class OSSIQNLogger:
    def __init__(self, level='INFO'):
        self.level = level
        self.levels = {'DEBUG': 0, 'INFO': 1, 'WARN': 2, 'ERROR': 3, 'CRITICAL': 4}
        self.log_file = os.path.join(os.getcwd(), 'ossiqn_bot.log')

    def _write(self, level, msg):
        ts = datetime.now().isoformat()
        icons = {'DEBUG': '🔍', 'INFO': '📌', 'WARN': '⚠️', 'ERROR': '❌', 'CRITICAL': '🚨'}
        icon = icons.get(level, '')
        line = f"[{ts}] [{level}] {icon} {msg}"
        if self.levels.get(level, 1) >= self.levels.get(self.level, 1):
            print(line)
        try:
            with open(self.log_file, 'a', encoding='utf-8') as f:
                f.write(line + '\n')
        except Exception:
            pass

    def debug(self, m): self._write('DEBUG', m)
    def info(self, m): self._write('INFO', m)
    def warn(self, m): self._write('WARN', m)
    def error(self, m): self._write('ERROR', m)
    def critical(self, m): self._write('CRITICAL', m)

class OSSIQNRateLimiter:
    def __init__(self, max_req, window_ms):
        self.max_req = max_req
        self.window_ms = window_ms / 1000.0
        self.requests = []

    def throttle(self):
        now = time.time()
        self.requests = [t for t in self.requests if now - t < self.window_ms]
        if len(self.requests) >= self.max_req:
            oldest = self.requests[0]
            wait_time = self.window_ms - (now - oldest) + 0.1
            time.sleep(wait_time)
            self.throttle()
            return
        self.requests.append(time.time())

class OSSIQNProxyManager:
    def __init__(self, proxies=None):
        self.proxies = proxies if proxies else []
        self.index = 0
        self.failures = {}

    def next(self):
        if not self.proxies:
            return None
        clean = [p for p in self.proxies if self.failures.get(p, 0) < 3]
        if not clean:
            self.failures = {}
            return self.proxies[0]
        proxy = clean[self.index % len(clean)]
        self.index += 1
        return proxy

    def mark_failed(self, proxy):
        if proxy:
            self.failures[proxy] = self.failures.get(proxy, 0) + 1

class OSSIQNHttpClient:
    def __init__(self, proxy_manager, rate_limiter, logger):
        self.proxy_manager = proxy_manager
        self.rate_limiter = rate_limiter
        self.logger = logger
        self.user_agents = [
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/121.0.0.0 Safari/537.36 Edg/121.0.0.0',
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.3 Safari/605.1.15',
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36',
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0'
        ]
        self.session = requests.Session()
        self.session.verify = False

    def _random_ua(self):
        return random.choice(self.user_agents)

    def get(self, url, options=None, retries=3):
        self.rate_limiter.throttle()
        time.sleep(random.uniform(0.8, 3.2))
        options = options or {}
        proxy = self.proxy_manager.next()
        proxies = {"http": proxy, "https": proxy} if proxy else None
        
        headers = {
            'User-Agent': self._random_ua(),
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
            'Accept-Encoding': 'gzip, deflate, br',
            'Upgrade-Insecure-Requests': '1',
            'Sec-Fetch-Dest': 'document',
            'Sec-Fetch-Mode': 'navigate',
            'Sec-Fetch-Site': 'none'
        }
        if 'headers' in options:
            headers.update(options['headers'])

        try:
            res = self.session.get(url, headers=headers, proxies=proxies, timeout=options.get('timeout', 20))
            res.raise_for_status()
            return {
                'status_code': res.status_code,
                'body': res.text,
                'url': url
            }
        except Exception as e:
            self.proxy_manager.mark_failed(proxy)
            if retries > 0:
                self.logger.warn(f"Hata: {e} - {url} - Tekrar ({retries})")
                time.sleep(random.uniform(2.0, 5.0))
                return self.get(url, options, retries - 1)
            else:
                raise e

class OSSIQNParser:
    @staticmethod
    def trendyol(html, url):
        try:
            price_match = re.search(r'"price":\s*([0-9.]+)', html)
            original_match = re.search(r'"originalPrice":\s*([0-9.]+)', html)
            name_match = re.search(r'"name":\s*"([^"]+)"', html)
            seller_match = re.search(r'"merchantName":\s*"([^"]+)"', html)
            stock_match = re.search(r'"stock":\s*([0-9]+)', html)
            buybox_match = re.search(r'"hasBuybox":\s*(true|false)', html)
            brand_match = re.search(r'"brandName":\s*"([^"]+)"', html)
            
            all_prices = [float(p) for p in re.findall(r'"price":\s*([0-9.]+)', html)]
            min_price = min(all_prices) if all_prices else None
            
            return {
                'platform': 'trendyol',
                'price': float(price_match.group(1)) if price_match else None,
                'original_price': float(original_match.group(1)) if original_match else None,
                'name': name_match.group(1) if name_match else None,
                'seller': seller_match.group(1) if seller_match else None,
                'stock': int(stock_match.group(1)) if stock_match else None,
                'has_buybox': True if buybox_match and buybox_match.group(1) == 'true' else False,
                'brand': brand_match.group(1) if brand_match else None,
                'min_seller_price': min_price,
                'timestamp': datetime.now().isoformat(),
                'url': url
            }
        except Exception:
            return None

    @staticmethod
    def hepsiburada(html, url):
        try:
            price_match = re.search(r'data-price="([0-9.,]+)"', html)
            name_match = re.search(r'<h1[^>]*class="[^"]*product-name[^"]*"[^>]*>([^<]+)<', html)
            seller_match = re.search(r'data-merchant-name="([^"]+)"', html)
            stock_match = re.search(r'data-stock="([0-9]+)"', html)
            
            def parse_price(s):
                if not s: return None
                return float(re.sub(r'[^0-9.]', '', s.replace(',', '.')))

            return {
                'platform': 'hepsiburada',
                'price': parse_price(price_match.group(1) if price_match else None),
                'name': name_match.group(1).strip() if name_match else None,
                'seller': seller_match.group(1) if seller_match else None,
                'stock': int(stock_match.group(1)) if stock_match else None,
                'has_buybox': None,
                'timestamp': datetime.now().isoformat(),
                'url': url
            }
        except Exception:
            return None

    @staticmethod
    def amazon(html, url):
        try:
            price_match = re.search(r'class="a-price-whole">([0-9,.]+)', html) or re.search(r'"priceAmount":([0-9.]+)', html)
            name_match = re.search(r'id="productTitle"[^>]*>\s*([^<]+)\s*<', html)
            buybox_match = re.search(r'id="buybox"', html)
            
            def parse_price(s):
                if not s: return None
                return float(re.sub(r'[^0-9.]', '', s.replace(',', '.')))

            return {
                'platform': 'amazon',
                'price': parse_price(price_match.group(1) if price_match else None),
                'name': name_match.group(1).strip() if name_match else None,
                'has_buybox': bool(buybox_match),
                'timestamp': datetime.now().isoformat(),
                'url': url
            }
        except Exception:
            return None

    @classmethod
    def detect(cls, url):
        if 'trendyol.com' in url: return 'trendyol'
        if 'hepsiburada.com' in url: return 'hepsiburada'
        if 'amazon.com.tr' in url or 'amazon.de' in url: return 'amazon'
        return 'generic'

    @classmethod
    def parse(cls, html, url):
        platform = cls.detect(url)
        parsers = {
            'trendyol': cls.trendyol,
            'hepsiburada': cls.hepsiburada,
            'amazon': cls.amazon
        }
        if platform in parsers:
            return parsers[platform](html, url)
        return None

class OSSIQNScorer:
    @staticmethod
    def calculate(current, previous, product):
        score = 0
        signals = []
        actions = []
        cur = current.get('price', 0) or 0
        prev = previous.get('price', cur) or cur
        my_price = product.get('my_price', 0)
        target_margin = product.get('target_margin', 15)
        cost_price = product.get('cost_price', 0)

        if cur > 0 and prev > 0 and cur < prev:
            drop = ((prev - cur) / prev) * 100
            if drop >= 30:
                score += 95
                signals.append({'type': 'CRITICAL_DROP', 'text': f"Fiyat %{drop:.1f} ÇÖKTÜ", 'severity': 'critical'})
                actions.append('Fiyatini acil guncelle')
            elif drop >= 20:
                score += 70
                signals.append({'type': 'MAJOR_DROP', 'text': f"Fiyat %{drop:.1f} dustu", 'severity': 'high'})
                actions.append('Fiyat guncellemesi gerekli')
            elif drop >= 10:
                score += 45
                signals.append({'type': 'MODERATE_DROP', 'text': f"Fiyat %{drop:.1f} geriledi", 'severity': 'medium'})

        if current.get('has_buybox') is False and previous.get('has_buybox') is True:
            score += 100
            signals.append({'type': 'BUYBOX_LOST', 'text': 'BUYBOX KAYBEDILDI!', 'severity': 'critical'})
            actions.append('Buybox kurtarma stratejisi uygula')

        if my_price > 0 and cur > 0 and cur < my_price:
            diff = ((my_price - cur) / my_price) * 100
            score += min(75, diff * 2)
            signals.append({'type': 'UNDERCUT', 'text': f"Rakip seni %{diff:.1f} gecti ({cur} TL < {my_price} TL)", 'severity': 'high'})
            actions.append(f"Fiyatini en az {int(cur * 0.99)} TL yap")

        prev_stock = previous.get('stock', 999) or 999
        cur_stock = current.get('stock', 999) or 999
        if cur_stock == 0 and prev_stock > 0:
            score += 80
            signals.append({'type': 'OUT_OF_STOCK', 'text': 'Rakip STOKTAN CIKTI!', 'severity': 'critical'})
            actions.append('Agresif fiyat artisi sansi')

        if cost_price > 0 and cur > 0:
            margin = ((cur - cost_price) / cur) * 100
            if margin < target_margin:
                score += 40
                signals.append({'type': 'BELOW_TARGET_MARGIN', 'text': f"Margin %{margin:.1f} - hedefin altinda", 'severity': 'high'})

        min_price = current.get('min_seller_price')
        if min_price and my_price > 0:
            lowest_diff = ((my_price - min_price) / my_price) * 100
            if lowest_diff > 5:
                score += 35
                signals.append({'type': 'NOT_LOWEST', 'text': f"En dusuk fiyat {min_price} TL - sen {my_price} TL", 'severity': 'medium'})

        severity = 'critical' if score >= 150 else 'high' if score >= 80 else 'medium' if score >= 40 else 'low'
        price_change_pct = f"{((cur - prev) / prev) * 100:.2f}" if prev > 0 else "0.00"

        return {
            'score': min(score, 300),
            'signals': signals,
            'actions': actions,
            'severity': severity,
            'price_change_pct': price_change_pct
        }

class OSSIQNTelegram:
    def __init__(self, token, chat_id, logger):
        self.token = token
        self.chat_id = chat_id
        self.logger = logger
        self.base_url = f"https://api.telegram.org/bot{self.token}"
        self.queue = []
        self.sending = False
        self.thread = threading.Thread(target=self._process_queue, daemon=True)
        self.thread.start()

    def _process_queue(self):
        while True:
            if self.queue and not self.sending:
                self.sending = True
                task = self.queue.pop(0)
                try:
                    self._api_call(task['method'], task['body'])
                except Exception as e:
                    self.logger.error(f"Telegram kuyruk hatasi: {e}")
                self.sending = False
                time.sleep(0.5)
            time.sleep(0.1)

    def _api_call(self, method, body):
        res = requests.post(f"{self.base_url}/{method}", json=body, timeout=20)
        res.raise_for_status()
        return res.json()

    def _build_message(self, product, data, result):
        sev_emoji = {'critical': '🚨', 'high': '🔴', 'medium': '🟡', 'low': '🟢'}
        em = sev_emoji.get(result['severity'], '📊')
        price_change = float(result['price_change_pct'])
        change_icon = '📉' if price_change < 0 else '📈' if price_change > 0 else '➡️'

        msg = f"{em} <b>OSSIQN ALARM | Skor: {result['score']}/300</b>\n"
        msg += "━━━━━━━━━━━━━━━━━━━━━\n"
        msg += f"📦 <b>Urun:</b> {product.get('name')}\n"
        msg += f"🏪 <b>Platform:</b> {str(data.get('platform', '?')).upper()}\n"
        if data.get('seller'): msg += f"👤 <b>Satici:</b> {data.get('seller')}\n"
        msg += "━━━━━━━━━━━━━━━━━━━━━\n"
        msg += f"💰 <b>Guncel Fiyat:</b> {data.get('price')} TL\n"
        
        if product.get('my_price'): msg += f"🎯 <b>Senin Fiyatin:</b> {product.get('my_price')} TL\n"
        if product.get('cost_price') and data.get('price'):
            margin = ((data['price'] - product['cost_price']) / data['price']) * 100
            msg += f"📊 <b>Guncel Margin:</b> %{margin:.1f}\n"
            
        msg += f"{change_icon} <b>Fiyat Degisimi:</b> {'+' if price_change > 0 else ''}{result['price_change_pct']}%\n"
        if data.get('stock') is not None: msg += f"📦 <b>Stok:</b> {data.get('stock')} adet\n"
        if data.get('min_seller_price'): msg += f"⬇️ <b>En Dusuk Fiyat:</b> {data.get('min_seller_price')} TL\n"
        msg += "━━━━━━━━━━━━━━━━━━━━━\n"
        msg += "⚠️ <b>Sinyaller:</b>\n"
        
        for s in result['signals']:
            sev = {'critical': '🚨', 'high': '🔴', 'medium': '🟡', 'low': '🔵'}
            msg += f"{sev.get(s['severity'], '•')} {s['text']}\n"
            
        if result['actions']:
            msg += "\n✅ <b>Onerilen Aksiyonlar:</b>\n"
            for i, a in enumerate(result['actions']):
                msg += f"{i + 1}. {a}\n"
                
        msg += f"\n🕐 <i>{datetime.now().strftime('%d.%m.%Y %H:%M:%S')}</i>"
        return msg

    def send_alert(self, product, data, result):
        text = self._build_message(product, data, result)
        keyboard = {"inline_keyboard": [[{"text": "🔗 Urunu Incele", "url": product['url']}]]}
        if product.get('my_listing_url'):
            keyboard["inline_keyboard"].append([{"text": "📝 Kendi Ilanim", "url": product['my_listing_url']}])
        
        self.queue.append({
            'method': 'sendMessage',
            'body': {
                'chat_id': self.chat_id,
                'text': text,
                'parse_mode': 'HTML',
                'reply_markup': keyboard
            }
        })

    def send_startup(self, count):
        msg = f"🟢 <b>OSSIQN Bot Baslatildi</b>\n\n📦 {count} urun izleniyor\n⏰ {datetime.now().strftime('%d.%m.%Y %H:%M:%S')}"
        self.queue.append({
            'method': 'sendMessage',
            'body': {'chat_id': self.chat_id, 'text': msg, 'parse_mode': 'HTML'}
        })

class OSSIQNDatabase:
    def __init__(self, db_path, logger):
        self.db_path = db_path
        self.logger = logger
        self.data = self._load()
        self._backup()

    def _load(self):
        if os.path.exists(self.db_path):
            try:
                with open(self.db_path, 'r', encoding='utf-8') as f:
                    return json.load(f)
            except Exception as e:
                self.logger.error(f"DB yukleme hatasi: {e}")
        return {'price_history': {}, 'alert_history': [], 'daily_stats': {}}

    def _backup(self):
        if os.path.exists(self.db_path):
            try:
                backup_path = self.db_path.replace('.json', f"_backup_{int(time.time())}.json")
                shutil.copy2(self.db_path, backup_path)
                dir_name = os.path.dirname(self.db_path) or '.'
                backups = sorted([f for f in os.listdir(dir_name) if '_backup_' in f])
                if len(backups) > 5:
                    for f in backups[:-5]:
                        os.remove(os.path.join(dir_name, f))
            except Exception:
                pass

    def save(self):
        try:
            if len(self.data['alert_history']) > 2000:
                self.data['alert_history'] = self.data['alert_history'][-2000:]
            tmp = self.db_path + '.tmp'
            with open(tmp, 'w', encoding='utf-8') as f:
                json.dump(self.data, f, ensure_ascii=False, indent=2)
            os.replace(tmp, self.db_path)
        except Exception as e:
            self.logger.error(f"DB kayit hatasi: {e}")

    def get_history(self, pid):
        return self.data['price_history'].get(pid)

    def set_history(self, pid, data):
        self.data['price_history'][pid] = data

    def is_alert_sent(self, hash_val):
        return any(a.get('hash') == hash_val for a in self.data['alert_history'])

    def record_alert(self, hash_val, pid, score):
        self.data['alert_history'].append({
            'hash': hash_val,
            'product_id': pid,
            'score': score,
            'time': datetime.now().isoformat()
        })

class OSSIQNBot:
    def __init__(self, config):
        _ossiqn_seal()
        self.config = config
        self.logger = OSSIQNLogger(config.get('log_level', 'INFO'))
        self.rate_limiter = OSSIQNRateLimiter(config.get('rate_limit', {}).get('max_requests', 10), config.get('rate_limit', {}).get('window_ms', 60000))
        self.proxy_manager = OSSIQNProxyManager(config.get('proxies', []))
        self.http_client = OSSIQNHttpClient(self.proxy_manager, self.rate_limiter, self.logger)
        self.telegram = OSSIQNTelegram(config['telegram']['token'], config['telegram']['chat_id'], self.logger)
        self.db = OSSIQNDatabase(config.get('database', './ossiqn_db.json'), self.logger)
        self.running = False
        self.stats = {'checked': 0, 'alerted': 0, 'errors': 0}
        self._setup_shutdown()

    def _setup_shutdown(self):
        def shutdown(signum, frame):
            self.logger.info("Kapatma sinyali alindi.")
            self.running = False
            self.db.save()
            sys.exit(0)
        signal.signal(signal.SIGINT, shutdown)
        signal.signal(signal.SIGTERM, shutdown)

    def _process_product(self, product):
        self.logger.debug(f"Isleniyor: {product['name']}")
        try:
            res = self.http_client.get(product['url'])
            current = OSSIQNParser.parse(res['body'], product['url'])
            if not current or not current.get('price'):
                return
                
            previous = self.db.get_history(product['id'])
            if previous:
                result = OSSIQNScorer.calculate(current, previous, product)
                self.logger.info(f"[{product['name']}] Skor: {result['score']} | Fiyat: {current['price']} | Sev: {result['severity']}")
                
                if result['score'] >= self.config.get('alert_threshold', 40):
                    sig_str = "_".join([s['type'] for s in result['signals']])
                    hash_input = f"{product['id']}_{current['price']}_{sig_str}"
                    hash_val = hashlib.md5(hash_input.encode()).hexdigest()
                    
                    if not self.db.is_alert_sent(hash_val):
                        self.telegram.send_alert(product, current, result)
                        self.db.record_alert(hash_val, product['id'], result['score'])
                        self.stats['alerted'] += 1
                        
            prev_data = self.db.get_history(product['id']) or {}
            price_log = prev_data.get('price_log', [])
            price_log.append({'price': current['price'], 'ts': current['timestamp']})
            if len(price_log) > 500:
                price_log = price_log[-500:]
            current['price_log'] = price_log
            
            self.db.set_history(product['id'], current)
            self.stats['checked'] += 1
            
        except Exception as e:
            self.logger.error(f"Urun isleme hatasi [{product['id']}]: {e}")
            self.stats['errors'] += 1

    def run_cycle(self):
        self.logger.info(f"--- Kontrol dongusu basladi ({len(self.config['products'])} urun) ---")
        for prod in self.config['products']:
            if not self.running: break
            self._process_product(prod)
        self.db.save()

    def start(self):
        _ossiqn_seal()
        self.running = True
        self.logger.info("OSSIQN E-TICARET BOTU v2.0 BASLATILIYOR")
        self.telegram.send_startup(len(self.config['products']))
        
        while self.running:
            self.run_cycle()
            time.sleep(self.config.get('check_interval', 5) * 60)

if __name__ == '__main__':
    bot = OSSIQNBot({
        'telegram': {'token': 'TOKEN_GIR', 'chat_id': 'CHAT_ID_GIR'},
        'database': './ossiqn_db.json',
        'check_interval': 5,
        'alert_threshold': 40,
        'rate_limit': {'max_requests': 8, 'window_ms': 60000},
        'products': [
            {
                'id': 'TY-001',
                'name': 'Ornek Urun 1',
                'url': 'https://www.trendyol.com/...',
                'my_price': 1500,
                'cost_price': 1100,
                'target_margin': 20
            }
        ]
    })
    bot.start()
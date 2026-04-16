<?php
// CODE BY OSSIQN - DO NOT REMOVE

function _ossiqn_seal() {
    $file = __FILE__;
    if (!file_exists($file)) {
        die();
    }
    
    $lines = file($file);
    if (trim($lines[1]) !== '// CODE BY OSSIQN - DO NOT REMOVE') {
        echo "\n[OSSIQN] KRITIK HATA: Imza satiri bozulmus veya silinmis.\n";
        echo "[OSSIQN] Dosyanin ikinci satirini asagidaki gibi geri ekleyin:\n";
        echo "[OSSIQN] // CODE BY OSSIQN - DO NOT REMOVE\n";
        exit(1);
    }
}

_ossiqn_seal();

set_time_limit(0);
ignore_user_abort(true);

class OSSIQNLogger {
    private $logFile;

    public function __construct() {
        $this->logFile = __DIR__ . '/ossiqn_bot.log';
    }

    private function write($level, $msg) {
        $ts = date('Y-m-d H:i:s');
        $icons = ['INFO' => '📌', 'WARN' => '⚠️', 'ERROR' => '❌', 'CRITICAL' => '🚨'];
        $icon = $icons[$level] ?? '';
        $line = "[$ts] [$level] $icon $msg" . PHP_EOL;
        
        echo nl2br($line);
        file_put_contents($this->logFile, $line, FILE_APPEND);
    }

    public function info($m) { $this->write('INFO', $m); }
    public function warn($m) { $this->write('WARN', $m); }
    public function error($m) { $this->write('ERROR', $m); }
    public function critical($m) { $this->write('CRITICAL', $m); }
}

class OSSIQNHttpClient {
    private $userAgents = [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.3 Safari/605.1.15',
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36'
    ];

    private function getRandomUa() {
        return $this->userAgents[array_rand($this->userAgents)];
    }

    public function get($url, $proxy = null) {
        usleep(rand(800000, 2500000));
        
        $ch = curl_init();
        $headers = [
            'User-Agent: ' . $this->getRandomUa(),
            'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            'Accept-Language: tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
            'Sec-Fetch-Dest: document',
            'Sec-Fetch-Mode: navigate',
            'Sec-Fetch-Site: none',
            'Upgrade-Insecure-Requests: 1'
        ];

        curl_setopt_array($ch, [
            CURLOPT_URL => $url,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false,
            CURLOPT_ENCODING => ''
        ]);

        if ($proxy) {
            curl_setopt($ch, CURLOPT_PROXY, $proxy);
        }

        $body = curl_exec($ch);
        $statusCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);

        if ($error || $statusCode >= 400) {
            return null;
        }

        return $body;
    }
}

class OSSIQNParser {
    public static function trendyol($html, $url) {
        preg_match('/"price":\s*([0-9.]+)/', $html, $priceMatch);
        preg_match('/"originalPrice":\s*([0-9.]+)/', $html, $originalMatch);
        preg_match('/"name":\s*"([^"]+)"/', $html, $nameMatch);
        preg_match('/"merchantName":\s*"([^"]+)"/', $html, $sellerMatch);
        preg_match('/"stock":\s*([0-9]+)/', $html, $stockMatch);
        preg_match('/"hasBuybox":\s*(true|false)/', $html, $buyboxMatch);

        preg_match_all('/"price":\s*([0-9.]+)/', $html, $allPrices);
        $minPrice = (!empty($allPrices[1])) ? min(array_map('floatval', $allPrices[1])) : null;

        return [
            'platform' => 'trendyol',
            'price' => isset($priceMatch[1]) ? floatval($priceMatch[1]) : null,
            'original_price' => isset($originalMatch[1]) ? floatval($originalMatch[1]) : null,
            'name' => isset($nameMatch[1]) ? html_entity_decode($nameMatch[1]) : null,
            'seller' => isset($sellerMatch[1]) ? html_entity_decode($sellerMatch[1]) : null,
            'stock' => isset($stockMatch[1]) ? intval($stockMatch[1]) : null,
            'has_buybox' => (isset($buyboxMatch[1]) && $buyboxMatch[1] === 'true'),
            'min_seller_price' => $minPrice,
            'timestamp' => date('c'),
            'url' => $url
        ];
    }

    public static function hepsiburada($html, $url) {
        preg_match('/data-price="([0-9.,]+)"/', $html, $priceMatch);
        preg_match('/<h1[^>]*class="[^"]*product-name[^"]*"[^>]*>([^<]+)</', $html, $nameMatch);
        preg_match('/data-merchant-name="([^"]+)"/', $html, $sellerMatch);
        preg_match('/data-stock="([0-9]+)"/', $html, $stockMatch);

        $price = null;
        if (isset($priceMatch[1])) {
            $cleanPrice = preg_replace('/[^0-9.]/', '', str_replace(',', '.', $priceMatch[1]));
            $price = floatval($cleanPrice);
        }

        return [
            'platform' => 'hepsiburada',
            'price' => $price,
            'name' => isset($nameMatch[1]) ? trim(html_entity_decode($nameMatch[1])) : null,
            'seller' => isset($sellerMatch[1]) ? html_entity_decode($sellerMatch[1]) : null,
            'stock' => isset($stockMatch[1]) ? intval($stockMatch[1]) : null,
            'has_buybox' => null,
            'timestamp' => date('c'),
            'url' => $url
        ];
    }

    public static function amazon($html, $url) {
        preg_match('/class="a-price-whole">([0-9,.]+)/', $html, $priceMatch);
        if (!$priceMatch) {
            preg_match('/"priceAmount":([0-9.]+)/', $html, $priceMatch);
        }
        
        preg_match('/id="productTitle"[^>]*>\s*([^<]+)\s*</', $html, $nameMatch);
        $buyboxMatch = strpos($html, 'id="buybox"') !== false;

        $price = null;
        if (isset($priceMatch[1])) {
            $cleanPrice = preg_replace('/[^0-9.]/', '', str_replace(',', '.', $priceMatch[1]));
            $price = floatval($cleanPrice);
        }

        return [
            'platform' => 'amazon',
            'price' => $price,
            'name' => isset($nameMatch[1]) ? trim(html_entity_decode($nameMatch[1])) : null,
            'has_buybox' => $buyboxMatch,
            'timestamp' => date('c'),
            'url' => $url
        ];
    }

    public static function parse($html, $url) {
        if (strpos($url, 'trendyol.com') !== false) return self::trendyol($html, $url);
        if (strpos($url, 'hepsiburada.com') !== false) return self::hepsiburada($html, $url);
        if (strpos($url, 'amazon.com.tr') !== false) return self::amazon($html, $url);
        return null;
    }
}

class OSSIQNScorer {
    public static function calculate($current, $previous, $product) {
        $score = 0;
        $signals = [];
        $actions = [];

        $cur = $current['price'] ?? 0;
        $prev = $previous['price'] ?? $cur;
        $myPrice = $product['my_price'] ?? 0;
        $costPrice = $product['cost_price'] ?? 0;
        $targetMargin = $product['target_margin'] ?? 15;

        if ($cur > 0 && $prev > 0 && $cur < $prev) {
            $drop = (($prev - $cur) / $prev) * 100;
            if ($drop >= 30) {
                $score += 95;
                $signals[] = ['type' => 'CRITICAL_DROP', 'text' => "Fiyat %" . round($drop, 1) . " ÇÖKTÜ", 'severity' => 'critical'];
                $actions[] = 'Fiyatını acil güncelle';
            } elseif ($drop >= 20) {
                $score += 70;
                $signals[] = ['type' => 'MAJOR_DROP', 'text' => "Fiyat %" . round($drop, 1) . " düştü", 'severity' => 'high'];
                $actions[] = 'Fiyat güncellemesi gerekli';
            } elseif ($drop >= 10) {
                $score += 45;
                $signals[] = ['type' => 'MODERATE_DROP', 'text' => "Fiyat %" . round($drop, 1) . " geriledi", 'severity' => 'medium'];
            }
        }

        if (isset($current['has_buybox']) && isset($previous['has_buybox'])) {
            if ($current['has_buybox'] === false && $previous['has_buybox'] === true) {
                $score += 100;
                $signals[] = ['type' => 'BUYBOX_LOST', 'text' => 'BUYBOX KAYBEDİLDİ!', 'severity' => 'critical'];
                $actions[] = 'Buybox kurtarma stratejisi uygula';
            }
        }

        if ($myPrice > 0 && $cur > 0 && $cur < $myPrice) {
            $diff = (($myPrice - $cur) / $myPrice) * 100;
            $score += min(75, $diff * 2);
            $signals[] = ['type' => 'UNDERCUT', 'text' => "Rakip seni %" . round($diff, 1) . " geçti ($cur TL < $myPrice TL)", 'severity' => 'high'];
            $actions[] = "Fiyatını en az " . floor($cur * 0.99) . " TL yap";
        }

        $prevStock = $previous['stock'] ?? 999;
        $curStock = $current['stock'] ?? 999;
        if ($curStock === 0 && $prevStock > 0) {
            $score += 80;
            $signals[] = ['type' => 'OUT_OF_STOCK', 'text' => 'Rakip STOKTAN ÇIKTI!', 'severity' => 'critical'];
            $actions[] = 'Agresif fiyat artışı şansı';
        }

        if ($costPrice > 0 && $cur > 0) {
            $margin = (($cur - $costPrice) / $cur) * 100;
            if ($margin < $targetMargin) {
                $score += 40;
                $signals[] = ['type' => 'BELOW_TARGET_MARGIN', 'text' => "Margin %" . round($margin, 1) . " — hedefin altında", 'severity' => 'high'];
            }
        }

        $severity = 'low';
        if ($score >= 150) $severity = 'critical';
        elseif ($score >= 80) $severity = 'high';
        elseif ($score >= 40) $severity = 'medium';

        $priceChangePct = ($prev > 0) ? round((($cur - $prev) / $prev) * 100, 2) : 0.00;

        return [
            'score' => min($score, 300),
            'signals' => $signals,
            'actions' => $actions,
            'severity' => $severity,
            'price_change_pct' => $priceChangePct
        ];
    }
}

class OSSIQNTelegram {
    private $token;
    private $chatId;

    public function __construct($token, $chatId) {
        $this->token = $token;
        $this->chatId = $chatId;
    }

    private function buildMessage($product, $data, $result) {
        $sevEmoji = ['critical' => '🚨', 'high' => '🔴', 'medium' => '🟡', 'low' => '🟢'];
        $em = $sevEmoji[$result['severity']] ?? '📊';
        $pChange = $result['price_change_pct'];
        $changeIcon = $pChange < 0 ? '📉' : ($pChange > 0 ? '📈' : '➡️');

        $msg = "$em <b>OSSIQN ALARM | Skor: {$result['score']}/300</b>\n";
        $msg .= "━━━━━━━━━━━━━━━━━━━━━\n";
        $msg .= "📦 <b>Ürün:</b> {$product['name']}\n";
        
        $platform = strtoupper($data['platform'] ?? '?');
        $msg .= "🏪 <b>Platform:</b> {$platform}\n";
        
        if (!empty($data['seller'])) {
            $msg .= "👤 <b>Satıcı:</b> {$data['seller']}\n";
        }
        
        $msg .= "━━━━━━━━━━━━━━━━━━━━━\n";
        $msg .= "💰 <b>Güncel Fiyat:</b> {$data['price']} TL\n";
        
        if (!empty($product['my_price'])) {
            $msg .= "🎯 <b>Senin Fiyatın:</b> {$product['my_price']} TL\n";
        }
        
        if (!empty($product['cost_price']) && $data['price'] > 0) {
            $margin = (($data['price'] - $product['cost_price']) / $data['price']) * 100;
            $msg .= "📊 <b>Güncel Margin:</b> %" . round($margin, 1) . "\n";
        }
        
        $sign = $pChange > 0 ? '+' : '';
        $msg .= "$changeIcon <b>Fiyat Değişimi:</b> {$sign}{$pChange}%\n";
        
        if (isset($data['stock'])) {
            $msg .= "📦 <b>Stok:</b> {$data['stock']} adet\n";
        }
        
        if (!empty($data['min_seller_price'])) {
            $msg .= "⬇️ <b>En Düşük Fiyat:</b> {$data['min_seller_price']} TL\n";
        }
        
        $msg .= "━━━━━━━━━━━━━━━━━━━━━\n";
        $msg .= "⚠️ <b>Sinyaller:</b>\n";
        
        foreach ($result['signals'] as $s) {
            $sEm = $sevEmoji[$s['severity']] ?? '•';
            $msg .= "{$sEm} {$s['text']}\n";
        }
        
        if (!empty($result['actions'])) {
            $msg .= "\n✅ <b>Önerilen Aksiyonlar:</b>\n";
            foreach ($result['actions'] as $i => $a) {
                $num = $i + 1;
                $msg .= "{$num}. {$a}\n";
            }
        }
        
        $msg .= "\n🕐 <i>" . date('d.m.Y H:i:s') . "</i>";
        return $msg;
    }

    public function sendAlert($product, $data, $result) {
        $text = $this->buildMessage($product, $data, $result);
        
        $inlineKeyboard = [
            [['text' => '🔗 Ürünü İncele', 'url' => $product['url']]]
        ];
        
        if (!empty($product['my_listing_url'])) {
            $inlineKeyboard[] = [['text' => '📝 Kendi İlanım', 'url' => $product['my_listing_url']]];
        }

        $payload = [
            'chat_id' => $this->chatId,
            'text' => $text,
            'parse_mode' => 'HTML',
            'reply_markup' => json_encode(['inline_keyboard' => $inlineKeyboard]),
            'disable_web_page_preview' => false
        ];

        $ch = curl_init("https://api.telegram.org/bot{$this->token}/sendMessage");
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => http_build_query($payload),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_TIMEOUT => 15
        ]);
        
        curl_exec($ch);
        curl_close($ch);
    }
}

class OSSIQNDatabase {
    private $dbPath;
    private $data;

    public function __construct($dbPath) {
        $this->dbPath = $dbPath;
        $this->data = $this->load();
    }

    private function load() {
        if (file_exists($this->dbPath)) {
            $content = file_get_contents($this->dbPath);
            $parsed = json_decode($content, true);
            if ($parsed) return $parsed;
        }
        return ['price_history' => [], 'alert_history' => []];
    }

    public function save() {
        if (count($this->data['alert_history']) > 2000) {
            $this->data['alert_history'] = array_slice($this->data['alert_history'], -2000);
        }
        file_put_contents($this->dbPath, json_encode($this->data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    }

    public function getHistory($id) {
        return $this->data['price_history'][$id] ?? null;
    }

    public function setHistory($id, $data) {
        $this->data['price_history'][$id] = $data;
    }

    public function isAlertSent($hash) {
        foreach ($this->data['alert_history'] as $a) {
            if ($a['hash'] === $hash) return true;
        }
        return false;
    }

    public function recordAlert($hash, $id, $score) {
        $this->data['alert_history'][] = [
            'hash' => $hash,
            'product_id' => $id,
            'score' => $score,
            'time' => date('c')
        ];
    }
}

class OSSIQNBot {
    private $config;
    private $logger;
    private $http;
    private $db;
    private $telegram;

    public function __construct($config) {
        _ossiqn_seal();
        $this->config = $config;
        $this->logger = new OSSIQNLogger();
        $this->http = new OSSIQNHttpClient();
        $this->db = new OSSIQNDatabase(__DIR__ . '/ossiqn_db.json');
        $this->telegram = new OSSIQNTelegram($config['telegram']['token'], $config['telegram']['chat_id']);
    }

    private function processProduct($product) {
        $this->logger->info("İşleniyor: {$product['name']}");
        
        $html = $this->http->get($product['url']);
        if (!$html) {
            $this->logger->warn("Veri çekilemedi: {$product['name']}");
            return;
        }

        $current = OSSIQNParser::parse($html, $product['url']);
        if (!$current || empty($current['price'])) {
            $this->logger->warn("Fiyat parse edilemedi: {$product['name']}");
            return;
        }

        $previous = $this->db->getHistory($product['id']);
        if ($previous) {
            $result = OSSIQNScorer::calculate($current, $previous, $product);
            $this->logger->info("[{$product['name']}] Skor: {$result['score']} | Fiyat: {$current['price']}");

            if ($result['score'] >= $this->config['alert_threshold']) {
                $sigStr = implode('_', array_column($result['signals'], 'type'));
                $hashInput = "{$product['id']}_{$current['price']}_{$sigStr}";
                $hashVal = md5($hashInput);

                if (!$this->db->isAlertSent($hashVal)) {
                    $this->telegram->sendAlert($product, $current, $result);
                    $this->db->recordAlert($hashVal, $product['id'], $result['score']);
                    $this->logger->info("Telegram bildirimi gönderildi: {$product['name']}");
                }
            }
        }

        $this->db->setHistory($product['id'], $current);
    }

    public function run() {
        $this->logger->info("OSSIQN E-TİCARET FİYAT BOTU v2.0 BAŞLATILDI");
        
        foreach ($this->config['products'] as $product) {
            $this->processProduct($product);
        }
        
        $this->db->save();
        $this->logger->info("Döngü tamamlandı ve veritabanı kaydedildi.");
    }
}

$config = [
    'telegram' => [
        'token' => 'BURAYA_TELEGRAM_TOKEN',
        'chat_id' => 'BURAYA_CHAT_ID'
    ],
    'alert_threshold' => 40,
    'products' => [
        [
            'id' => 'TY-001',
            'platform' => 'trendyol',
            'name' => 'Örnek Ürün 1',
            'url' => 'https://www.trendyol.com/...',
            'my_price' => 1500,
            'cost_price' => 1100,
            'target_margin' => 20,
            'my_listing_url' => 'https://www.trendyol.com/satici/...'
        ],
        [
            'id' => 'HB-001',
            'platform' => 'hepsiburada',
            'name' => 'Örnek Ürün 2',
            'url' => 'https://www.hepsiburada.com/...',
            'my_price' => 899,
            'cost_price' => 650,
            'target_margin' => 18
        ]
    ]
];

$bot = new OSSIQNBot($config);
$bot->run();

?>
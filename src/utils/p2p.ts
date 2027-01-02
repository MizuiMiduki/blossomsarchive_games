// 完全サーバーレス・ゼロトラスト WebRTC P2P コネクション管理
import QRCode from 'qrcode';

export interface P2PConnectionEvents {
  onConnected: () => void;
  onMessage: (data: unknown) => void;
  onDisconnected: () => void;
  onError: (error: string) => void;
}

// Base64URL エンコード / デコード
function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
  const binary = atob(base64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// URLや前後の空白からP2Pコード本体を抽出
export function extractCodeFromInput(raw: string): string {
  const trimmed = raw.trim();
  const hashOrQueryMatch = trimmed.match(/(?:p2p_offer|p2p_answer)=([^&#\s]+)/);
  if (hashOrQueryMatch?.[1]) {
    try {
      return decodeURIComponent(hashOrQueryMatch[1]);
    } catch {
      return hashOrQueryMatch[1];
    }
  }
  return trimmed;
}

// DataChannel専用SDPから最小限の接続情報だけを抽出して超圧縮 (QRコードを大きく読みやすくする)
function packMinimalDataChannelSdp(sdp: RTCSessionDescriptionInit): string | null {
  if (!sdp.sdp || (sdp.type !== 'offer' && sdp.type !== 'answer')) return null;
  const lines = sdp.sdp.split(/\r?\n/);
  const ufrag = lines.find((l) => l.startsWith('a=ice-ufrag:'))?.slice(12);
  const pwd = lines.find((l) => l.startsWith('a=ice-pwd:'))?.slice(10);
  const fp = lines.find((l) => l.startsWith('a=fingerprint:sha-256 '))?.slice(22);
  const setup = lines.find((l) => l.startsWith('a=setup:'))?.slice(8) || (sdp.type === 'offer' ? 'actpass' : 'active');
  const mid = lines.find((l) => l.startsWith('a=mid:'))?.slice(6) || '0';
  if (!ufrag || !pwd || !fp) return null;

  // UDP candidate（relay + srflx + host）を最大6件まで保持
  const allCands = lines
    .filter((l) => l.startsWith('a=candidate:') && l.toLowerCase().includes(' udp '))
    .map((l) => l.slice(12));
  const relay = allCands.filter((c) => c.includes(' typ relay'));
  const srflx = allCands.filter((c) => c.includes(' typ srflx'));
  const ipv4Host = allCands.filter((c) => c.includes(' typ host') && !c.includes('.local') && !c.includes(':'));
  const otherHost = allCands.filter((c) => c.includes(' typ host') && (c.includes('.local') || c.includes(':')));
  const cands = [...relay.slice(0, 2), ...srflx.slice(0, 2), ...ipv4Host.slice(0, 2), ...otherHost.slice(0, 2)].slice(0, 6);

  return JSON.stringify([sdp.type === 'offer' ? 0 : 1, ufrag, pwd, fp.replace(/:/g, ''), setup, cands, mid]);
}

function unpackMinimalDataChannelSdp(jsonStr: string): RTCSessionDescriptionInit | null {
  try {
    const arr = JSON.parse(jsonStr);
    if (!Array.isArray(arr) || arr.length < 6) return null;
    const [t, ufrag, pwd, fpHex, setup, cands, midRaw] = arr as [number, string, string, string, string, string[], string?];
    const mid = midRaw || '0';
    const fpPairs = fpHex.match(/.{2}/g);
    if (!fpPairs) return null;
    const fp = fpPairs.join(':');
    const candLines = (Array.isArray(cands) ? cands : []).map((c) => `a=candidate:${c}`);
    const sdp = [
      'v=0',
      'o=- 0 2 IN IP4 127.0.0.1',
      's=-',
      't=0 0',
      `a=group:BUNDLE ${mid}`,
      'a=msid-semantic: WMS',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
      'c=IN IP4 0.0.0.0',
      `a=ice-ufrag:${ufrag}`,
      `a=ice-pwd:${pwd}`,
      'a=ice-options:trickle',
      `a=fingerprint:sha-256 ${fp}`,
      `a=setup:${setup}`,
      `a=mid:${mid}`,
      'a=sctp-port:5000',
      'a=max-message-size:262144',
      ...candLines,
      '',
    ].join('\r\n');
    return { type: t === 0 ? 'offer' : 'answer', sdp };
  } catch {
    return null;
  }
}

// SDPをコンパクトな文字列に圧縮 (最小SDP + deflate-rawで約1/4〜1/5に圧縮)
export async function compressSdpAsync(sdp: RTCSessionDescriptionInit): Promise<string> {
  const minimal = packMinimalDataChannelSdp(sdp);
  if (minimal && typeof CompressionStream !== 'undefined') {
    try {
      const stream = new Blob([minimal]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      const buf = await new Response(stream).arrayBuffer();
      return 's:' + toBase64Url(new Uint8Array(buf));
    } catch {
      // フォールバック
    }
  }
  const json = JSON.stringify(sdp);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      const buf = await new Response(stream).arrayBuffer();
      return 'z:' + toBase64Url(new Uint8Array(buf));
    } catch {
      // フォールバック
    }
  }
  return compressSdp(sdp);
}

// 圧縮文字列または従来Base64からSDPを復元
export async function decompressSdpAsync(encoded: string): Promise<RTCSessionDescriptionInit | null> {
  const code = extractCodeFromInput(encoded);
  if (code.startsWith('s:') && typeof DecompressionStream !== 'undefined') {
    try {
      const bytes = fromBase64Url(code.slice(2));
      const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const minimalJson = await new Response(stream).text();
      const restored = unpackMinimalDataChannelSdp(minimalJson);
      if (restored) return restored;
    } catch {
      return null;
    }
  }
  if (code.startsWith('z:') && typeof DecompressionStream !== 'undefined') {
    try {
      const bytes = fromBase64Url(code.slice(2));
      const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const json = await new Response(stream).text();
      const parsed = JSON.parse(json);
      if (parsed && typeof parsed === 'object' && parsed.type && parsed.sdp) {
        return parsed;
      }
    } catch {
      return null;
    }
  }
  return decompressSdp(code);
}

// SDPをコンパクトなBase64文字列に圧縮 (同期フォールバック用)
export function compressSdp(sdp: RTCSessionDescriptionInit): string {
  const json = JSON.stringify(sdp);
  return btoa(encodeURIComponent(json).replace(/%([0-9A-F]{2})/g, (_, p1) => {
    return String.fromCharCode(parseInt(p1, 16));
  }));
}

// Base64からSDPを復元
export function decompressSdp(encoded: string): RTCSessionDescriptionInit | null {
  try {
    const json = decodeURIComponent(
      Array.prototype.map
        .call(atob(encoded.trim()), (c: string) => {
          return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        })
        .join('')
    );
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || !parsed.type || !parsed.sdp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface CustomIceConfig {
  urls: string;
  username?: string;
  credential?: string;
}

const CUSTOM_ICE_STORAGE_KEY = 'ba_custom_ice_config';

export function getCustomIceConfig(): CustomIceConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CUSTOM_ICE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CustomIceConfig;
    if (!parsed || typeof parsed.urls !== 'string' || !parsed.urls.trim()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCustomIceConfig(config: CustomIceConfig | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!config || !config.urls.trim()) {
      window.localStorage.removeItem(CUSTOM_ICE_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(CUSTOM_ICE_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function getActiveIceServers(): RTCIceServer[] {
  const custom = getCustomIceConfig();
  if (!custom) return [];
  const urls = custom.urls
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if (urls.length === 0) return [];
  const entry: RTCIceServer = { urls };
  if (custom.username?.trim()) entry.username = custom.username.trim();
  if (custom.credential?.trim()) entry.credential = custom.credential.trim();
  return [entry];
}

export class ZeroTrustP2P {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private events: P2PConnectionEvents;

  constructor(events: P2PConnectionEvents) {
    this.events = events;
  }

  private createPeerConnection(): RTCPeerConnection {
    // デフォルトは同一ネットワーク内完結 (iceServers: [])。ユーザーが自前STUN/TURNを設定した場合のみ使用。
    const pc = new RTCPeerConnection({
      iceServers: getActiveIceServers(),
    });
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') {
        this.events.onError(
          '同一Wi-Fi内での接続に失敗しました。同じ通常Wi-Fiに接続しているか確認してください（別回線・4G/5Gでの対戦には自前のSTUN/TURN設定が必要です）。'
        );
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        this.events.onError(
          '接続がタイムアウトしました。同じWi-Fiに接続するか、別回線の場合は自前STUN/TURNを設定してください。'
        );
      }
    };
    return pc;
  }

  // ホスト側: 部屋を作成し、招待コード (Offer) を生成
  async createHostOffer(): Promise<string> {
    this.close();

    this.pc = this.createPeerConnection();

    // 暗号化DataChannelを作成
    this.dc = this.pc.createDataChannel('blossom_game_channel', {
      ordered: true, // 順序保証
    });

    this.setupDataChannel(this.dc);

    // ICE Candidate の収集完了を待ってから完全なOfferを返す（最大2500msでフォールバック）
    return new Promise((resolve, reject) => {
      if (!this.pc) return reject(new Error('PeerConnection not initialized'));

      let resolved = false;
      const finish = () => {
        if (resolved) return;
        resolved = true;
        if (this.pc?.localDescription) {
          compressSdpAsync(this.pc.localDescription).then(resolve).catch(() => {
            if (this.pc?.localDescription) {
              resolve(compressSdp(this.pc.localDescription));
            } else {
              reject(new Error('SDP generation failed'));
            }
          });
        } else {
          reject(new Error('SDP generation failed'));
        }
      };

      const timeoutId = setTimeout(finish, 2500);

      this.pc.onicecandidate = (event) => {
        if (!event.candidate) {
          clearTimeout(timeoutId);
          finish();
        }
      };

      this.pc
        .createOffer()
        .then((offer) => this.pc?.setLocalDescription(offer))
        .catch((err) => {
          clearTimeout(timeoutId);
          reject(err);
        });
    });
  }

  // ゲスト側: ホストの招待コードを受け取り、応答コード (Answer) を生成
  async joinGuest(offerCode: string): Promise<string> {
    this.close();

    const offer = await decompressSdpAsync(offerCode);
    if (!offer) throw new Error('無効な招待コードです。');

    this.pc = this.createPeerConnection();

    this.pc.ondatachannel = (event) => {
      this.dc = event.channel;
      this.setupDataChannel(this.dc);
    };

    // ICE Candidate の収集完了を待ってから完全なAnswerを返す（setLocalDescriptionの前にリスナー登録）
    return new Promise((resolve, reject) => {
      if (!this.pc) return reject(new Error('PeerConnection not initialized'));

      let resolved = false;
      const finish = () => {
        if (resolved) return;
        resolved = true;
        if (this.pc?.localDescription) {
          compressSdpAsync(this.pc.localDescription).then(resolve).catch(() => {
            if (this.pc?.localDescription) {
              resolve(compressSdp(this.pc.localDescription));
            } else {
              reject(new Error('Answer SDP generation failed'));
            }
          });
        } else {
          reject(new Error('Answer SDP generation failed'));
        }
      };

      const timeoutId = setTimeout(finish, 2500);

      this.pc.onicecandidate = (event) => {
        if (!event.candidate) {
          clearTimeout(timeoutId);
          finish();
        }
      };

      this.pc
        .setRemoteDescription(new RTCSessionDescription(offer))
        .then(() => this.pc?.createAnswer())
        .then((answer) => (answer ? this.pc?.setLocalDescription(answer) : undefined))
        .catch((err) => {
          clearTimeout(timeoutId);
          reject(err);
        });
    });
  }

  // ホスト側: ゲストの応答コード (Answer) を適用してP2P直結を完了
  async completeHostConnection(answerCode: string): Promise<void> {
    if (!this.pc) throw new Error('接続が初期化されていません。');
    if (this.pc.signalingState === 'stable') return;

    const answer = await decompressSdpAsync(answerCode);
    if (!answer) throw new Error('無効な応答コードです。');

    await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
  }

  private setupDataChannel(channel: RTCDataChannel) {
    channel.onopen = () => {
      console.log('ZeroTrust P2P DataChannel Opened!');
      this.events.onConnected();
    };

    channel.onclose = () => {
      console.log('ZeroTrust P2P DataChannel Closed');
      this.events.onDisconnected();
    };

    channel.onerror = (err) => {
      console.error('DataChannel Error:', err);
      this.events.onError('通信エラーが発生しました。');
    };

    channel.onmessage = (event) => {
      try {
        // パケットサイズ上限チェック (16KB)
        if (typeof event.data === 'string' && event.data.length > 16384) {
          console.error('Security Alert: Payload size exceeded');
          return;
        }
        const parsed = JSON.parse(event.data);
        this.events.onMessage(parsed);
      } catch (err) {
        console.error('Security Alert: Malformed message payload', err);
      }
    };
  }

  // メッセージ送信 (暗号化DataChannel経由)
  send(data: unknown): boolean {
    if (!this.dc || this.dc.readyState !== 'open') {
      return false;
    }
    try {
      this.dc.send(JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  // 切断処理
  close() {
    if (this.dc) {
      this.dc.close();
      this.dc = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
  }

  // 招待URL生成 (スマホカメラで読み取ると自動でゲームが開き参加画面へ)
  static buildInviteUrl(offerCode: string): string {
    if (typeof window === 'undefined') return offerCode;
    return `${window.location.origin}${window.location.pathname}#p2p_offer=${encodeURIComponent(offerCode)}`;
  }

  // URLハッシュ/クエリからP2P招待コードを取得
  static extractOfferFromLocation(): string | null {
    if (typeof window === 'undefined') return null;
    const raw = window.location.hash || window.location.search;
    if (!raw) return null;
    const match = raw.match(/p2p_offer=([^&#]+)/);
    if (!match?.[1]) return null;
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }

  // QRコード生成ヘルパー (スマホカメラで読み取りやすい高解像度・低誤り訂正レベルでドットを大きく描画)
  static async toQrCode(text: string): Promise<string> {
    try {
      return await QRCode.toDataURL(text, {
        width: 512,
        margin: 3,
        errorCorrectionLevel: 'L',
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
      });
    } catch {
      return '';
    }
  }
}

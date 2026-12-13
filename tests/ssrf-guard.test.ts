import { describe, expect, it } from 'vitest';
import {
  fetchWithLimits,
  isBlockedIp,
  SsrfGuardError,
  validateUrlSyntax,
} from '../src/utils/ssrf-guard';
import { siteConfig } from '../src/config/site';

describe('SSRF Guard — URL syntax & protocol validation', () => {
  it('accepts clean http and https URLs', () => {
    expect(validateUrlSyntax('https://example.com/path?a=1').hostname).toBe('example.com');
    expect(validateUrlSyntax('http://sub.example.org:8080/health').port).toBe('8080');
  });

  it('rejects disallowed protocols', () => {
    for (const url of [
      'file:///etc/passwd',
      'ftp://example.com/file',
      'gopher://127.0.0.1:6379/_INFO',
      'data:text/html,<script>alert(1)</script>',
      'javascript:alert(1)',
    ]) {
      expect(() => validateUrlSyntax(url)).toThrow(SsrfGuardError);
    }
  });

  it('rejects embedded credentials', () => {
    expect(() => validateUrlSyntax('https://admin:secret@example.com/')).toThrow(SsrfGuardError);
    expect(() => validateUrlSyntax('https://user@example.com/')).toThrow(SsrfGuardError);
  });

  it('rejects localhost, internal TLDs, and non-standard numeric IP encodings', () => {
    const badUrls = [
      'http://localhost:3000',
      'http://api.localhost/test',
      'http://printer.local/status',
      'http://metadata.internal/computeMetadata/v1/',
      'http://1.0.0.127.in-addr.arpa/',
      'http://2130706433/',
      'http://0x7f000001/',
      'http://0177.0.0.1/',
      'http://127.1/',
    ];
    for (const url of badUrls) {
      expect(() => validateUrlSyntax(url)).toThrow(SsrfGuardError);
    }
  });
});

describe('SSRF Guard — IPv4 and IPv6 CIDR blocklists', () => {
  it('blocks loopback, RFC1918, CGNAT, link-local metadata, ULA, and unspecified/broadcast IPs', () => {
    const blocked = [
      '127.0.0.1',
      '127.255.255.254',
      '10.0.0.1',
      '172.16.0.1',
      '172.31.255.254',
      '192.168.1.1',
      '100.64.0.1',
      '100.127.255.254',
      '169.254.169.254',
      '0.0.0.0',
      '255.255.255.255',
      '::1',
      '::',
      'fe80::1',
      'fc00::1',
      'fd12:3456:789a::1',
      '::ffff:127.0.0.1',
      '::ffff:169.254.169.254',
      '::ffff:10.0.0.5',
    ];
    for (const ip of blocked) {
      expect(isBlockedIp(ip), `Expected ${ip} to be blocked`).toBe(true);
    }
  });

  it('allows public IPv4 and IPv6 addresses', () => {
    const allowed = ['1.1.1.1', '8.8.8.8', '93.184.216.34', '172.32.0.1', '100.63.255.255', '2606:4700:4700::1111'];
    for (const ip of allowed) {
      expect(isBlockedIp(ip), `Expected ${ip} to be allowed`).toBe(false);
    }
  });
});

describe('SSRF Guard — fetchWithLimits redirect, DNS, UA, and body size enforcement', () => {
  const publicDns = async () => ['93.184.216.34'];

  it('sends BenchrixBot User-Agent and traces valid redirects', async () => {
    let seenUserAgent = '';
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      seenUserAgent = new Headers(init?.headers).get('user-agent') ?? '';
      if (url === 'http://example.com/') {
        return new Response(null, { status: 301, headers: { Location: 'https://example.com/final' } });
      }
      return new Response('<html><title>OK</title></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      });
    };

    const res = await fetchWithLimits('http://example.com/', {
      fetchImpl: mockFetch,
      dnsResolver: publicDns,
    });
    expect(seenUserAgent).toBe(siteConfig.userAgent);
    expect(res.redirects).toHaveLength(1);
    expect(res.finalUrl).toBe('https://example.com/final');
    expect(res.bodyText).toContain('OK');
  });

  it('blocks redirect hops targeting cloud metadata or private DNS resolutions', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(null, { status: 302, headers: { Location: 'http://169.254.169.254/latest/meta-data/' } });

    await expect(
      fetchWithLimits('https://example.com/start', { fetchImpl: mockFetch, dnsResolver: publicDns }),
    ).rejects.toThrow(SsrfGuardError);

    const rebindingFetch: typeof fetch = async () =>
      new Response(null, { status: 302, headers: { Location: 'https://internal-hop.example.com/' } });

    await expect(
      fetchWithLimits('https://example.com/start', {
        fetchImpl: rebindingFetch,
        dnsResolver: async (host) => (host === 'internal-hop.example.com' ? ['10.20.30.40'] : ['93.184.216.34']),
      }),
    ).rejects.toThrow(/blocked network range/i);
  });

  it('enforces maximum 5 redirect hops', async () => {
    let hop = 0;
    const loopFetch: typeof fetch = async () => {
      hop += 1;
      return new Response(null, { status: 302, headers: { Location: `https://example.com/hop-${hop}` } });
    };

    await expect(
      fetchWithLimits('https://example.com/start', { fetchImpl: loopFetch, dnsResolver: publicDns }),
    ).rejects.toThrow(/maximum redirect limit/i);
  });

  it('aborts streaming responses exceeding 512 KB', async () => {
    const oversizedFetch: typeof fetch = async () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(300 * 1024));
          controller.enqueue(new Uint8Array(300 * 1024));
          controller.close();
        },
      });
      return new Response(stream, { status: 200 });
    };

    await expect(
      fetchWithLimits('https://example.com/large', { fetchImpl: oversizedFetch, dnsResolver: publicDns }),
    ).rejects.toThrow(/exceeded the 524288 byte/i);
  });
});

import type { ToolDefinition } from './types';

export const dnsEmailAuthCheckerTool: ToolDefinition = {
  slug: 'dns-email-auth-checker',
  title: 'DNS & Email Authentication Checker',
  shortName: 'DNS & Email Auth',
  category: 'Network & Security',
  executionMode: 'Hybrid Edge API',
  tagline: 'Inspect live A, AAAA, MX, TXT, NS, CAA records and audit recursive RFC 7208 SPF lookups, DMARC policies, and DKIM selectors via DNS-over-HTTPS.',
  description: 'Audit domain DNS records (A, AAAA, MX, TXT, NS, CAA) and validate email authentication posture including recursive RFC 7208 SPF 10-lookup limits, DMARC tags, and DKIM keys.',
  readingTimeMinutes: 9,
  tags: ['DNS', 'SPF', 'DKIM', 'DMARC', 'RFC 7208', 'Email Security'],
  lastReviewed: '2026-12-13',
  guideTitle: 'DNS Resolution, RFC 7208 SPF Lookup Limits, and DMARC Alignment Architecture',
  guideHtml: `
<h2>How DNS-over-HTTPS (DoH) and Email Authentication Work Together</h2>
<p>Delivering authenticated email and operating resilient web services depend on authoritative DNS records distributed across the global resolver hierarchy. When a browser or Edge API inspects a domain via DNS-over-HTTPS (RFC 8484), queries are transmitted over TLS-encrypted HTTP GET requests to recursive resolvers such as Cloudflare <code>1.1.1.1</code> using structured JSON or DNS wireformat payloads. DoH queries execute DNSSEC validation on the resolver side and return authoritative TTLs, resource record types, and CNAME chains cleanly without opening raw UDP/TCP port 53 sockets.</p>

<p>Email authentication builds three complementary cryptographic and network-policy controls directly on top of DNS TXT records: Sender Policy Framework (SPF, RFC 7208), DomainKeys Identified Mail (DKIM, RFC 6376), and Domain-based Message Authentication, Reporting, and Conformance (DMARC, RFC 7489). Receiving Mail Transfer Agents (MTAs) evaluate these three records during the SMTP transaction and message ingestion pipeline to distinguish legitimate senders from domain spoofing.</p>

<h3>SPF Mechanics and the RFC 7208 10-Lookup Hard Limit</h3>
<p>SPF authorizes sending IP addresses for the envelope sender (<code>RFC5321.MailFrom</code> / Return-Path) domain. When a receiving MTA validates SPF, it fetches the <code>v=spf1</code> TXT record at the domain and evaluates mechanisms left to right. Mechanisms fall into two categories with respect to DNS query cost:</p>

<ul>
  <li><strong>Zero-lookup mechanisms:</strong> <code>ip4:</code>, <code>ip6:</code>, and <code>all</code> evaluate strictly against the literal IP ranges already present in the TXT string and consume zero additional DNS queries.</li>
  <li><strong>Lookup-consuming mechanisms:</strong> <code>include:</code>, <code>a</code>, <code>mx</code>, <code>ptr</code>, <code>exists:</code>, and the <code>redirect=</code> modifier each trigger at least one DNS lookup—and <code>include:</code> triggers recursive lookups into the included domain's own SPF record.</li>
</ul>

<p>To prevent DNS amplification attacks and unbounded resolver latency during spam floods, RFC 7208 Section 4.6.4 mandates a strict ceiling of <strong>10 DNS-querying mechanisms and modifiers per SPF evaluation</strong> (plus a separate limit of 10 lookups per <code>mx</code> or <code>ptr</code> expansion). Exceeding 10 lookups causes compliant receivers such as Gmail, Microsoft 365, and Proofpoint to return <code>PermError</code>, which fails SPF authentication and degrades inbox deliverability.</p>

<h3>DKIM Selectors and Cryptographic Canonicalization</h3>
<p>Unlike SPF, which validates the connecting SMTP client IP and breaks whenever mail is forwarded by a mailing list or alias, DKIM attaches an RSA or Ed25519 digital signature directly in the <code>DKIM-Signature</code> message header. The header specifies a signing domain (<code>d=</code>) and selector (<code>s=</code>), instructing the receiver to query <code>&lt;selector&gt;._domainkey.&lt;domain&gt;</code> for the public key TXT record. Key rotation is performed by publishing a new selector (for example <code>s2._domainkey</code>) prior to signing outbound traffic with the new private key, keeping the previous selector published until in-flight retries drain.</p>

<h3>DMARC Policy Enforcement and Identifier Alignment</h3>
<p>DMARC bridges the gap between what the SMTP envelope says and what the human recipient actually sees in the <code>RFC5322.From</code> header. Neither raw SPF nor raw DKIM alone requires the visible <code>From:</code> domain to match the authenticated domain. DMARC enforces <strong>identifier alignment</strong>: at least one of SPF (envelope domain) or DKIM (<code>d=</code> domain) must pass AND align with the organizational domain (relaxed mode <code>r</code>, default) or exact domain (strict mode <code>s</code>) of the visible <code>From:</code> address.</p>

<h2>Production DNS &amp; Email Auth Verification Code</h2>
<p>Applications sending transactional mail or onboarding custom customer sending domains should verify SPF lookup budgets and DMARC tags programmatically before enabling outbound mail. The TypeScript snippet below queries DNS-over-HTTPS and flags RFC 7208 lookup violations.</p>

<pre><code class="language-typescript">interface DohTxtResponse {
  Answer?: Array&lt;{ type: number; TTL: number; data: string }&gt;;
}

const LOOKUP_TERMS = new Set(['include', 'a', 'mx', 'ptr', 'exists', 'redirect']);

export async function fetchTxtRecords(domain: string): Promise&lt;string[]&gt; {
  const url = \`https://cloudflare-dns.com/dns-query?name=\${encodeURIComponent(domain)}&type=TXT\`;
  const res = await fetch(url, { headers: { Accept: 'application/dns-json' } });
  if (!res.ok) throw new Error(\`DoH error: \${res.status}\`);
  const data = (await res.json()) as DohTxtResponse;
  return (data.Answer ?? [])
    .filter((a) =&gt; a.type === 16)
    .map((a) =&gt; a.data.replace(/^"|"$/g, '').replace(/"\s+"/g, ''));
}

export function countDirectSpfLookups(spfRecord: string): number {
  return spfRecord
    .split(/\s+/)
    .slice(1)
    .reduce((count, token) =&gt; {
      const bare = token.replace(/^[+\-~?]/, '');
      const mech = bare.split(/[:=/]/)[0]?.toLowerCase() ?? '';
      return count + (LOOKUP_TERMS.has(mech) ? 1 : 0);
    }, 0);
}
</code></pre>

<h2>SPF vs. DKIM vs. DMARC Operational Comparison</h2>
<table>
  <thead>
    <tr>
      <th>Control</th>
      <th>DNS Record Location</th>
      <th>Validated Identity</th>
      <th>Survives Forwarding</th>
      <th>Primary Failure Mode</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>SPF (RFC 7208)</td>
      <td><code>example.com</code> TXT (<code>v=spf1</code>)</td>
      <td>Connecting MTA IP vs. Envelope Return-Path</td>
      <td>No (breaks without SRS rewriting)</td>
      <td>&gt;10 recursive DNS lookups (PermError) or multiple SPF TXT records</td>
    </tr>
    <tr>
      <td>DKIM (RFC 6376)</td>
      <td><code>&lt;sel&gt;._domainkey.example.com</code> TXT</td>
      <td>Cryptographic hash of headers and body</td>
      <td>Yes (unless headers/body altered)</td>
      <td>1024-bit weak RSA keys or truncated 2048-bit TXT strings</td>
    </tr>
    <tr>
      <td>DMARC (RFC 7489)</td>
      <td><code>_dmarc.example.com</code> TXT (<code>v=DMARC1</code>)</td>
      <td>Alignment of SPF or DKIM with visible From header</td>
      <td>Yes (if aligned DKIM passes)</td>
      <td>Stuck at <code>p=none</code> indefinitely or missing <code>rua=</code> reports</td>
    </tr>
    <tr>
      <td>CAA (RFC 8659)</td>
      <td><code>example.com</code> CAA</td>
      <td>Authorized TLS Certificate Authorities</td>
      <td>Not applicable (TLS issuance)</td>
      <td>Blocking automated ACME renewals during CA failover</td>
    </tr>
  </tbody>
</table>

<h2>Real-World Edge Cases and Security Pitfalls</h2>
<ul>
  <li><strong>Multiple SPF TXT Records:</strong> Publishing two separate <code>v=spf1</code> TXT records at the same domain (for instance, adding a marketing vendor record instead of merging it into the existing record) is an automatic RFC 7208 <code>PermError</code>. A domain must publish at most one <code>v=spf1</code> record.</li>
  <li><strong>Quoted 255-Byte TXT Splitting for 2048-bit DKIM Keys:</strong> DNS TXT character-strings are capped at 255 octets per string segment. A 2048-bit RSA DKIM public key exceeds 255 bytes and must be split into two adjacent quoted chunks inside a single TXT record, which resolvers concatenate before base64 decoding.</li>
  <li><strong>Missing <code>_dmarc</code> Subdomain Coverage:</strong> By default, organizational <code>p=reject</code> applies to subdomains too unless overridden with <code>sp=</code>. However, parked domains that send zero email should publish <code>v=spf1 -all</code> and <code>v=DMARC1; p=reject; sp=reject; rua=mailto:...</code> to prevent attackers from spoofing lookalike subdomain addresses.</li>
  <li><strong>Softfail (<code>~all</code>) vs. Hardfail (<code>-all</code>) Behavior:</strong> While <code>-all</code> signals strict rejection, modern receivers rely on DMARC policy (<code>p=quarantine</code> or <code>p=reject</code>) rather than raw SPF <code>-all</code> alone because mailing lists and forwarders routinely break unaligned SPF.</li>
  <li><strong>MX Records Pointing to CNAMEs:</strong> RFC 5321 prohibits MX target hostnames from resolving via CNAMEs. Always point MX records directly to hostnames with A/AAAA records.</li>
</ul>

<h2>Step-by-Step Email Deliverability Debugging Workflow</h2>
<p>When legitimate transactional emails land in spam or trigger bounce errors, follow a deterministic triage sequence: first, verify apex TXT records contain exactly one <code>v=spf1</code> record and that recursive lookup counts stay at or below 10; second, inspect raw received message headers (<code>Authentication-Results</code>) to see which DKIM selector signed the message and verify that selector's public key via DNS; third, check <code>_dmarc</code> alignment tags (<code>adkim</code>, <code>aspf</code>) and confirm the visible <code>From:</code> organizational domain matches your DKIM <code>d=</code> domain; fourth, inspect <code>CAA</code> records whenever TLS certificate issuance for mail or web endpoints unexpectedly fails.</p>
`,
  faqs: [
    {
      question: 'Why does SPF fail if my domain exceeds 10 DNS lookups?',
      answer:
        'RFC 7208 enforces a hard ceiling of 10 DNS-querying mechanisms (include, a, mx, ptr, exists, redirect) per SPF check to protect receivers from DNS amplification loops. Exceeding 10 triggers an SPF PermError, which DMARC treats as an authentication failure.',
    },
    {
      question: 'What is the difference between DMARC p=none, p=quarantine, and p=reject?',
      answer:
        'p=none monitors traffic and sends aggregate reports without blocking mail. p=quarantine instructs receivers to route failing messages to spam or quarantine. p=reject instructs receivers to reject unauthenticated messages outright at SMTP time.',
    },
    {
      question: 'How do I find which DKIM selector a domain uses?',
      answer:
        'DKIM selectors are not discoverable by walking DNS because DNS does not allow enumerating arbitrary _domainkey subdomains. Instead, inspect the s= tag inside the DKIM-Signature header of an actual email sent by that domain, or check common provider defaults such as google, selector1, selector2, s1, or k1.',
    },
    {
      question: 'Can a domain have multiple SPF TXT records?',
      answer:
        'No. Publishing more than one TXT record beginning with v=spf1 at the same hostname violates RFC 7208 Section 3.2 and forces receiving servers to return PermError. Merge all authorized senders into a single TXT record.',
    },
    {
      question: 'Why does CAA matter alongside MX and email authentication records?',
      answer:
        'CAA (Certification Authority Authorization) records restrict which Certificate Authorities may issue TLS certificates for your domain, reducing unauthorized certificate issuance for both HTTPS web endpoints and MTA-STS / STARTTLS mail servers.',
    },
  ],
};

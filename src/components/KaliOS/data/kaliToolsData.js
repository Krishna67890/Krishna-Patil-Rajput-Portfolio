export const KALI_TOOL_CATEGORIES = [
  'All Tools',
  'Information Gathering',
  'Vulnerability Analysis',
  'Web Applications',
  'Password Attacks',
  'Wireless Attacks',
  'Exploitation Tools',
  'Sniffing & Spoofing',
  'Forensics',
  'Reverse Engineering',
];

export const KALI_TOOLS = [
  {
    id: 'nmap',
    name: 'Nmap',
    command: 'nmap',
    category: 'Information Gathering',
    level: 'Beginner',
    tagline: 'Network Mapper & Service Discovery Engine',
    accent: '#38bdf8',
    iconType: 'radar',
    description:
      'Nmap (Network Mapper) is an open-source utility for network discovery and security auditing. It discovers hosts, open ports, running services, and OS fingerprints on authorized networks.',
    purpose:
      'Map network topology, verify firewall rules, inventory active services on your own hosts, and detect unexpected open ports.',
    beginnerExplanation:
      'Think of Nmap like knocking politely on the numbered doors (ports) of a server you own to see which services are listening and what software versions they advertise.',
    usageInstructions: [
      'Always verify written authorization or run strictly against localhost / isolated lab VMs.',
      'Start with a fast port check (-F) or service version detection (-sV) on 127.0.0.1.',
      'Use -Pn when host discovery ICMP pings are blocked in a lab firewall.',
      'Save results using -oN scan_report.txt for documentation.',
    ],
    exampleCommands: [
      'nmap -sV 127.0.0.1',
      'nmap -F localhost',
      'nmap -sC -sV -p 80,443,3000 dvwa.local',
    ],
    safePracticeExample: 'nmap -sV -p 22,80,443,3000 127.0.0.1',
    expectedOutput: `[SIMULATED LAB OUTPUT - Target: 127.0.0.1]
Starting Nmap 7.95 ( https://nmap.org ) at 2026-12-17 18:30 IST
Nmap scan report for localhost (127.0.0.1)
Host is up (0.00018s latency).

PORT     STATE  SERVICE    VERSION
22/tcp   open   ssh        OpenSSH 9.6p1 Debian (protocol 2.0)
80/tcp   open   http       nginx 1.24.0 (DVWA Mock Lab)
443/tcp  closed https
3000/tcp open   ppp        Node.js Express (Local Lab App)

Service detection performed. Please report any incorrect results.
Nmap done: 1 IP address (1 host up) scanned in 0.42 seconds`,
    safetyNote:
      'Authorized Lab Only: Never run port scans against public IPs, external domains, or corporate networks without explicit written permission.',
  },
  {
    id: 'wireshark',
    name: 'Wireshark',
    command: 'wireshark',
    category: 'Sniffing & Spoofing',
    level: 'Beginner',
    tagline: 'Deep Packet Inspection & Protocol Analyzer',
    accent: '#06b6d4',
    iconType: 'wave',
    description:
      'Wireshark is the world’s foremost network protocol analyzer. It lets you capture and interactively inspect packets flowing over a network interface or stored in PCAP files.',
    purpose:
      'Troubleshoot latency, inspect DNS/HTTP/TLS handshakes, verify encryption, and analyze captured lab PCAP files.',
    beginnerExplanation:
      'Wireshark works like a transparent magnifying glass over a network cable—showing each envelope (packet), its sender, receiver, and protocol headers.',
    usageInstructions: [
      'Select a local interface such as lo (loopback) or eth0 in a test lab.',
      'Apply display filters like http, dns, tcp.port == 80, or ip.addr == 127.0.0.1.',
      'Right-click a TCP packet and select Follow -> TCP Stream to inspect plaintext protocols.',
      'Practice with offline .pcap files from legal CTF archives.',
    ],
    exampleCommands: [
      'wireshark -i lo -f "port 80"',
      'tshark -r ~/lab_capture.pcap -Y "dns"',
      'tshark -i eth0 -c 10',
    ],
    safePracticeExample: 'wireshark -i lo',
    expectedOutput: `[SIMULATED LAB CAPTURE - Interface: lo (127.0.0.1)]
Capturing on 'Loopback: lo'
No.  Time      Source      Destination  Protocol  Length  Info
1    0.000000  127.0.0.1   127.0.0.1    TCP       74      51432 -> 80 [SYN] Seq=0
2    0.000084  127.0.0.1   127.0.0.1    TCP       74      80 -> 51432 [SYN, ACK]
3    0.000140  127.0.0.1   127.0.0.1    TCP       66      51432 -> 80 [ACK]
4    0.000412  127.0.0.1   127.0.0.1    HTTP      148     GET /login.php HTTP/1.1
5    0.001205  127.0.0.1   127.0.0.1    HTTP      312     HTTP/1.1 200 OK (text/html)`,
    safetyNote:
      'Privacy Rule: Only capture traffic on networks and devices you own or are explicitly authorized to monitor.',
  },
  {
    id: 'metasploit',
    name: 'Metasploit Framework',
    command: 'msfconsole',
    category: 'Exploitation Tools',
    level: 'Intermediate',
    tagline: 'Modular Penetration Testing & Validation Framework',
    accent: '#ef4444',
    iconType: 'shield',
    description:
      'Metasploit Framework is an extensible platform for developing, testing, and validating security vulnerabilities against controlled lab targets.',
    purpose:
      'Verify whether a known CVE patch is applied in an authorized staging environment and learn how defensive mitigations block exploits.',
    beginnerExplanation:
      'Metasploit organizes security checks, auxiliary scanners, and proof-of-concept modules into a searchable console so testers can validate weaknesses safely in lab VMs.',
    usageInstructions: [
      'Launch the simulated console with msfconsole.',
      'Search modules with search <keyword> (e.g., search http_version).',
      'Select an auxiliary scanner module with use auxiliary/scanner/http/http_version.',
      'Configure RHOSTS to an isolated training target (e.g., 127.0.0.1) and inspect options.',
    ],
    exampleCommands: [
      'msfconsole -q',
      'search auxiliary/scanner/http',
      'use auxiliary/scanner/portscan/tcp',
    ],
    safePracticeExample: 'msfconsole',
    expectedOutput: `[SIMULATED TRAINING CONSOLE - NO LIVE EXPLOITATION]
       =[ metasploit v6.4.12-dev-sim                     ]
+ -- --=[ 2430 exploits - 1255 auxiliary - 431 post      ]
+ -- --=[ 1468 payloads - 47 encoders - 11 nops          ]

msf6 > use auxiliary/scanner/http/http_version
msf6 auxiliary(scanner/http/http_version) > set RHOSTS 127.0.0.1
RHOSTS => 127.0.0.1
msf6 auxiliary(scanner/http/http_version) > run
[+] 127.0.0.1:80 nginx/1.24.0 (DVWA Mock Lab)
[*] Scanned 1 of 1 hosts (100% complete)`,
    safetyNote:
      'Strict Educational Simulation: Exploits are never executed here. Never test Metasploit modules on any system without explicit authorization.',
  },
  {
    id: 'burpsuite',
    name: 'Burp Suite',
    command: 'burpsuite',
    category: 'Web Applications',
    level: 'Intermediate',
    tagline: 'Intercepting Web Proxy & Security Testing Workbench',
    accent: '#f97316',
    iconType: 'globe',
    description:
      'Burp Suite is an integrated platform for auditing web application security, featuring an intercepting HTTP/HTTPS proxy, Repeater, Decoder, and Comparer.',
    purpose:
      'Inspect HTTP requests/responses, test input validation, examine session cookies, and audit APIs built by your own team.',
    beginnerExplanation:
      'Burp sits between your browser and a local test website, letting you pause an HTTP request, inspect headers or parameters, and replay modified requests safely.',
    usageInstructions: [
      'Configure your browser proxy to 127.0.0.1:8080 inside your test environment.',
      'Send a sample request from DVWA or OWASP Juice Shop to Repeater.',
      'Inspect security headers (CSP, HttpOnly, SameSite, HSTS).',
      'Use Decoder to inspect Base64, URL encoding, and JWT payloads.',
    ],
    exampleCommands: [
      'burpsuite --project-file=~/lab_audit.burp',
      'curl -x http://127.0.0.1:8080 http://dvwa.local',
    ],
    safePracticeExample: 'burpsuite',
    expectedOutput: `[SIMULATED PROXY INTERCEPT - 127.0.0.1:8080]
Target: http://dvwa.local/api/profile
---- Request ----
GET /api/profile HTTP/1.1
Host: dvwa.local
Cookie: PHPSESSID=sim_session_98a2f; security=low
User-Agent: Mozilla/5.0 (Kali Lab Browser)

---- Response ----
HTTP/1.1 200 OK
X-Frame-Options: SAMEORIGIN
Content-Type: application/json
{"user":"student","role":"learner","lab":true}`,
    safetyNote:
      'Scope Reminder: Only proxy and test web apps you own or intentionally vulnerable local apps like DVWA / Juice Shop.',
  },
  {
    id: 'nikto',
    name: 'Nikto',
    command: 'nikto',
    category: 'Vulnerability Analysis',
    level: 'Beginner',
    tagline: 'Web Server Misconfiguration & Header Scanner',
    accent: '#eab308',
    iconType: 'search',
    description:
      'Nikto is a classic open-source web server scanner that checks local or authorized web servers for outdated software, default files, and missing HTTP security headers.',
    purpose:
      'Identify misconfigurations such as directory indexing, missing X-Content-Type-Options, or exposed sample files on development servers.',
    beginnerExplanation:
      'Nikto runs a checklist of known web server misconfigurations against a web server you manage—like checking if you accidentally left debug pages enabled.',
    usageInstructions: [
      'Point Nikto strictly at localhost or a local lab VM using -h.',
      'Review findings about missing headers and outdated banner disclosures.',
      'Fix misconfigurations in nginx/Apache and re-run to verify.',
    ],
    exampleCommands: [
      'nikto -h http://127.0.0.1',
      'nikto -h http://dvwa.local -Tuning 123',
    ],
    safePracticeExample: 'nikto -h http://127.0.0.1',
    expectedOutput: `[SIMULATED LAB SCAN - Target: http://127.0.0.1:80]
- Nikto v2.5.0
+ Target IP:          127.0.0.1
+ Target Hostname:    localhost
+ Target Port:        80
+ Server: nginx/1.24.0
+ /: The anti-clickjacking X-Frame-Options header is not present.
+ /: The X-Content-Type-Options header is not set.
+ /robots.txt: Entry '/admin-lab/' should be reviewed manually.
+ 1 host(s) tested (Simulated safe audit)`,
    safetyNote:
      'Noisy Scanner: Nikto generates high request volumes and logs. Use strictly on authorized staging/local servers.',
  },
  {
    id: 'gobuster',
    name: 'Gobuster',
    command: 'gobuster',
    category: 'Web Applications',
    level: 'Beginner',
    tagline: 'Fast Directory, File & Virtual Host Discovery Tool',
    accent: '#22c55e',
    iconType: 'folder',
    description:
      'Gobuster is a Go-based tool used in authorized assessments to discover hidden web directories, backup files, and virtual hosts using wordlists.',
    purpose:
      'Verify that forgotten staging folders, `.git` directories, or unlinked endpoints are not accidentally exposed on your web app.',
    beginnerExplanation:
      'Imagine checking a local test website with a dictionary of common folder names like `/admin`, `/backup`, or `/api` to make sure nothing sensitive is accidentally public.',
    usageInstructions: [
      'Use `dir` mode for directory enumeration on localhost or a lab target.',
      'Provide a wordlist with `-w` (e.g., `/usr/share/wordlists/dirb/common.txt`).',
      'Filter status codes with `-s` or `-b` as needed.',
    ],
    exampleCommands: [
      'gobuster dir -u http://127.0.0.1 -w /usr/share/wordlists/dirb/common.txt',
      'gobuster dir -u http://dvwa.local -w common.txt -x php,txt',
    ],
    safePracticeExample: 'gobuster dir -u http://127.0.0.1 -w common.txt',
    expectedOutput: `[SIMULATED LAB ENUMERATION - http://127.0.0.1]
===============================================================
Gobuster v3.6 (Simulated)
[+] Url:                     http://127.0.0.1
[+] Wordlist:                /usr/share/wordlists/dirb/common.txt
[+] Status codes:            200,204,301,302,307,401,403
===============================================================
/assets               (Status: 301) [Size: 169]
/docs                 (Status: 200) [Size: 2048]
/login.php            (Status: 200) [Size: 1520]
/robots.txt           (Status: 200) [Size: 64]
===============================================================
Finished`,
    safetyNote:
      'Authorized Targets Only: Directory brute-forcing can trigger rate limits or WAF alerts; only run on local/authorized labs.',
  },
  {
    id: 'john',
    name: 'John the Ripper',
    command: 'john',
    category: 'Password Attacks',
    level: 'Intermediate',
    tagline: 'Offline Password Strength Auditing & Hash Cracker',
    accent: '#a855f7',
    iconType: 'key',
    description:
      'John the Ripper is a fast offline password strength auditor used by defenders and penetration testers to detect weak passwords in test hash files.',
    purpose:
      'Audit password policies offline by checking if sample hashes match common dictionaries or simple mangling rules.',
    beginnerExplanation:
      'Instead of guessing passwords over a network, John tests candidate words locally against a mathematical hash (like SHA-256 or bcrypt) to demonstrate why weak passwords are risky.',
    usageInstructions: [
      'Create a sample hash file in your lab directory (e.g., sample_hashes.txt).',
      'Run John with a wordlist like rockyou.txt and specify --format if needed.',
      'Use --show to display cracked demo entries.',
    ],
    exampleCommands: [
      'john --wordlist=/usr/share/wordlists/rockyou.txt sample_hashes.txt',
      'john --format=raw-sha256 --show sample_hashes.txt',
    ],
    safePracticeExample: 'john --wordlist=demo_words.txt ~/lab_hashes.txt',
    expectedOutput: `[SIMULATED OFFLINE HASH AUDIT - Demo Lab File]
Using default input encoding: UTF-8
Loaded 2 password hashes with no different salts (Raw-SHA256 [SHA256 256/256 AVX2 8x])
Press 'q' or Ctrl-C to abort, almost any other key for status
labpass123       (demo_user1)
kali             (test_account)
2g 0:00:00:00 DONE (2026-12-17) 100.0%
Session completed. (Always use strong 14+ char passphrases!)`,
    safetyNote:
      'Educational Policy Auditing: Only audit password hashes you generated for training or have explicit authorization to test.',
  },
  {
    id: 'hashcat',
    name: 'Hashcat',
    command: 'hashcat',
    category: 'Password Attacks',
    level: 'Advanced',
    tagline: 'High-Speed Hash Recovery & Cryptographic Auditing',
    accent: '#ec4899',
    iconType: 'cpu',
    description:
      'Hashcat is an advanced password recovery utility supporting hundreds of hash algorithms (MD5, SHA-256, bcrypt, NTLM, WPA-PBKDF2) for offline password strength validation.',
    purpose:
      'Benchmark hash resistance against brute-force/dictionary attacks and teach why slow key derivation (Argon2/bcrypt) protects user accounts.',
    beginnerExplanation:
      'Hashcat demonstrates how quickly weak passwords hashed with fast algorithms (like MD5) can be guessed, proving why modern apps must use salted slow hashes.',
    usageInstructions: [
      'Identify the hash mode number (-m 0 for MD5, -m 1400 for SHA-256, -m 3200 for bcrypt).',
      'Specify attack mode (-a 0 dictionary, -a 3 mask).',
      'Practice only on self-created educational hashes.',
    ],
    exampleCommands: [
      'hashcat -m 1400 -a 0 sample_sha256.txt wordlist.txt',
      'hashcat -b -m 1400',
    ],
    safePracticeExample: 'hashcat -m 1400 -a 0 ~/sample_sha256.txt demo.txt',
    expectedOutput: `[SIMULATED HASHCAT BENCHMARK / AUDIT]
hashcat (v6.2.6-sim) starting
Mode...........: 1400 (SHA2-256)
Target.........: ~/sample_sha256.txt (1 simulated hash)
Status.........: Cracked (Educational Demo)
ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f:password123
Time.Started...: 0.01 secs`,
    safetyNote:
      'Defensive Takeaway: Fast hashes like MD5/SHA256 are unsafe for passwords; always use Argon2id or bcrypt with unique salts.',
  },
  {
    id: 'aircrack',
    name: 'Aircrack-ng',
    command: 'aircrack-ng',
    category: 'Wireless Attacks',
    level: 'Intermediate',
    tagline: 'Wi-Fi Security Auditing & WPA2 Handshake Lab Suite',
    accent: '#14b8a6',
    iconType: 'wifi',
    description:
      'Aircrack-ng is a suite of tools to assess Wi-Fi network security, focusing on monitoring, packet capture analysis, and WPA/WPA2-PSK passphrase strength auditing.',
    purpose:
      'Learn how 802.11 4-way handshakes work and verify that your own home/lab Wi-Fi router uses a strong WPA2/WPA3 passphrase.',
    beginnerExplanation:
      'When a device connects to Wi-Fi, it performs a 4-step cryptographic handshake. Analyzing a sample lab capture teaches why weak Wi-Fi passwords must be avoided and why WPA3 SAE improves security.',
    usageInstructions: [
      'Never target neighbor or public Wi-Fi networks.',
      'Practice exclusively with sample `.cap` capture files inside an isolated lab.',
      'Inspect captured 4-way EAPOL handshakes and understand WPA3 defenses.',
    ],
    exampleCommands: [
      'aircrack-ng -w demo_wordlist.txt ~/sample_lab_handshake.cap',
      'aircrack-ng --help',
    ],
    safePracticeExample: 'aircrack-ng -w demo.txt ~/sample_lab.cap',
    expectedOutput: `[SIMULATED OFFLINE .CAP LAB ANALYSIS]
Opening ~/sample_lab.cap
Read 412 packets (Simulated Training Capture).
   #  BSSID              ESSID            Encryption
   1  02:00:00:AA:BB:CC  Kali-Lab-WiFi    WPA (1 handshake)

KEY FOUND! [ LabDemoPass2026 ]
Master Key     : 8A 1C 99 ... (simulated)
Takeaway: Enable WPA3-SAE & use 16+ char random passphrases.`,
    safetyNote:
      'Illegal to jam, deauth, or audit third-party Wi-Fi networks. Practice only on offline lab captures or routers you own.',
  },
  {
    id: 'hydra',
    name: 'Hydra',
    command: 'hydra',
    category: 'Password Attacks',
    level: 'Intermediate',
    tagline: 'Parallelized Login & Authentication Stress Tester',
    accent: '#f43f5e',
    iconType: 'lock',
    description:
      'THC-Hydra is a login testing tool supporting SSH, FTP, HTTP forms, and databases to demonstrate the importance of rate limiting, account lockouts, and MFA.',
    purpose:
      'Test whether your own staging login endpoints enforce rate-limiting, fail2ban, and strong credential policies.',
    beginnerExplanation:
      'Hydra shows what happens if a login page has no rate limit or CAPTCHA—automated attempts can try many passwords rapidly unless defenders enable MFA and lockouts.',
    usageInstructions: [
      'Only point Hydra at localhost / DVWA / your own test container.',
      'Use small demo wordlists (-l user -P small_list.txt) to observe fail2ban or HTTP 429 behavior.',
      'Verify blue-team defenses detect the attempt in /var/log/auth.log.',
    ],
    exampleCommands: [
      'hydra -l testuser -P demo_list.txt ssh://127.0.0.1 -t 4',
      'hydra -l admin -P demo_list.txt 127.0.0.1 http-post-form "/login.php:user=^USER^&pass=^PASS^:Invalid"',
    ],
    safePracticeExample: 'hydra -l student -P demo.txt ssh://127.0.0.1',
    expectedOutput: `[SIMULATED LOCAL LAB TEST - ssh://127.0.0.1]
Hydra v9.5 (Simulated Lab) starting
[DATA] max 4 tasks per 1 server, overall 4 tasks, 5 login tries
[ATTEMPT] target 127.0.0.1 - login "student" - pass "123456"
[429/DEFENSE] Rate-limit / Fail2Ban triggered after 3 attempts on 127.0.0.1!
0 valid passwords found (Rate limiting successfully mitigated brute-force).`,
    safetyNote:
      'Never run credential stuffing or brute-force tests against any external service or third-party account.',
  },
  {
    id: 'sqlmap',
    name: 'SQLMap',
    command: 'sqlmap',
    category: 'Web Applications',
    level: 'Intermediate',
    tagline: 'Automated SQL Injection Detection & Verification Tool',
    accent: '#f59e0b',
    iconType: 'database',
    description:
      'SQLMap automates detecting and understanding SQL injection flaws in intentionally vulnerable training apps so developers learn why parameterized queries are critical.',
    purpose:
      'Verify SQL injection vulnerabilities in local training environments (like DVWA) and validate fixes using prepared statements.',
    beginnerExplanation:
      'If a website glues user input directly into a database query, SQLMap can spot that bug. Developers use it in local labs to prove why parameterized queries (`?` placeholders) are mandatory.',
    usageInstructions: [
      'Test strictly against local training targets such as http://dvwa.local/vulnerabilities/sqli/?id=1.',
      'Observe the injectable parameter and SQL syntax detected.',
      'Patch the code with prepared statements and re-test to confirm remediation.',
    ],
    exampleCommands: [
      'sqlmap -u "http://dvwa.local/item?id=1" --batch',
      'sqlmap -u "http://localhost:3000/api/search?q=test" --banner',
    ],
    safePracticeExample: 'sqlmap -u "http://dvwa.local/item?id=1" --batch',
    expectedOutput: `[SIMULATED LAB RUN - http://dvwa.local/item?id=1]
[*] testing connection to the target URL
[*] testing if the target URL content is stable
[*] testing 'AND boolean-based blind - WHERE or HAVING clause'
[+] GET parameter 'id' appears to be 'AND boolean-based blind' injectable (Lab Mock)
[*] the back-end DBMS is SQLite (Mock DVWA)
Remediation: Replace string concatenation with parameterized queries.`,
    safetyNote:
      'Strictly Prohibited on real websites without written authorization. Practice only on DVWA, Juice Shop, or your own local code.',
  },
  {
    id: 'ghidra',
    name: 'Ghidra',
    command: 'ghidra',
    category: 'Reverse Engineering',
    level: 'Advanced',
    tagline: 'Software Reverse Engineering & Decompiler Suite',
    accent: '#8b5cf6',
    iconType: 'binary',
    description:
      'Ghidra is a software reverse engineering (SRE) framework created by the NSA that disassembles and decompiles compiled binaries into readable C-like pseudocode.',
    purpose:
      'Analyze compiled binaries, solve reverse-engineering CTF challenges, inspect firmware, and understand how compilers optimize code.',
    beginnerExplanation:
      'When you only have a compiled program (machine code) and not its source code, Ghidra translates assembly instructions back into readable C-style functions.',
    usageInstructions: [
      'Create a Ghidra project and import a safe sample binary or CTF crackme.',
      'Run Auto-Analyze to identify functions, strings, and cross-references.',
      'Inspect `main()` in the Decompiler window alongside the Assembly listing.',
    ],
    exampleCommands: [
      'ghidra',
      'file ~/Scripts/sample_binary && strings ~/Scripts/sample_binary',
    ],
    safePracticeExample: 'ghidra ~/lab_crackme.elf',
    expectedOutput: `[SIMULATED GHIDRA DECOMPILER PREVIEW]
Binary: lab_crackme.elf (ELF 64-bit LSB x86-64)
Function: main() @ 0x00401136
-----------------------------------------
int main(int argc, char **argv) {
  char buf[32];
  printf("Enter lab token: ");
  fgets(buf, 32, stdin);
  if (strcmp(buf, "KALI_LAB_OK\\n") == 0) {
    puts("[+] Access granted (Simulated Crackme)");
  }
  return 0;
}`,
    safetyNote:
      'Malware Analysis Safety: Only inspect unknown binaries inside an isolated, offline sandbox VM.',
  },
  {
    id: 'autopsy',
    name: 'Autopsy',
    command: 'autopsy',
    category: 'Forensics',
    level: 'Intermediate',
    tagline: 'Digital Forensics & Disk Image Investigation Platform',
    accent: '#3b82f6',
    iconType: 'microscope',
    description:
      'Autopsy is a digital forensics platform and graphical interface to The Sleuth Kit used to inspect disk images, recover deleted artifacts, and build timelines.',
    purpose:
      'Investigate incident-response disk images, examine browser/file metadata, verify SHA-256 chain-of-custody hashes, and recover deleted lab files.',
    beginnerExplanation:
      'Autopsy acts like a digital crime-scene lab kit—letting investigators inspect a read-only copy of a disk image to reconstruct what happened without altering original evidence.',
    usageInstructions: [
      'Always work on a verified read-only image copy (e.g., .dd or .E01).',
      'Create a new case and add the disk image as a Data Source.',
      'Run ingest modules (Hash Lookup, File Type Identification, Timeline).',
    ],
    exampleCommands: [
      'autopsy',
      'sha256sum ~/lab_disk_image.dd',
    ],
    safePracticeExample: 'autopsy ~/lab_case.img',
    expectedOutput: `[SIMULATED AUTOPSY FORENSICS CASE]
Case Name: Incident_Lab_01
Data Source: usb_training_image.dd (SHA256 verified)
Artifacts Indexed:
  - Deleted Files Recovered: 3 (notes_deleted.txt, config.bak, log.csv)
  - EXIF Metadata Entries: 4
  - Timeline Events: 128 timestamps (UTC)`,
    safetyNote:
      'Chain of Custody: Forensic analysis must only be performed on authorized devices or training disk images.',
  },
  {
    id: 'maltego',
    name: 'Maltego',
    command: 'maltego',
    category: 'Information Gathering',
    level: 'Beginner',
    tagline: 'Visual Link Analysis & OSINT Graph Platform',
    accent: '#6366f1',
    iconType: 'graph',
    description:
      'Maltego is an interactive data mining and link-analysis tool that visualizes relationships between public entities such as domains, DNS records, ASNs, and organizations.',
    purpose:
      'Map an organization’s authorized public attack surface, visualize DNS/MX/NS relationships, and document OSINT findings clearly.',
    beginnerExplanation:
      'Maltego draws an interactive mind-map of how domains, IP addresses, and public DNS records connect together—making complex recon data easy to see.',
    usageInstructions: [
      'Start with an authorized domain entity on a new graph.',
      'Run passive DNS / Whois / MX record transforms.',
      'Inspect connected nodes to spot forgotten subdomains or misconfigured mail records.',
    ],
    exampleCommands: [
      'maltego',
      'dig +short kali.local ANY',
    ],
    safePracticeExample: 'maltego --demo kali.local',
    expectedOutput: `[SIMULATED OSINT ENTITY GRAPH - kali.local]
Root Entity: Domain [kali.local]
  ├── NS Record ──> ns1.kali.local (127.0.0.53)
  ├── A Record  ──> 10.0.2.15 (Simulated Lab Host)
  ├── MX Record ──> mail.kali.local (Priority 10)
  └── Subdomain ──> dvwa.kali.local (Training App)`,
    safetyNote:
      'Passive OSINT Ethics: Respect privacy laws, terms of service, and authorized engagement boundaries.',
  },
];

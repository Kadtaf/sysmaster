// Networking courses, English translation (the French course is the reference; see index.mjs).
export default {
  'reseau-adressage': {
    title: 'Networking: addressing, VLANs and routing',
    summary: 'Split a network into subnets, understand which way a packet leaves, and separate uses with VLANs without creating a loop.',
    modules: ['Addressing and routing', 'Segmenting the local network'],
    lessons: {
      'sous-reseaux': {
        title: 'Work out a subnet without a calculator',
        objectives: ['Find the network address, broadcast and host count of a prefix', 'Tell whether two addresses are on the same network'],
        contentMd: `## Why

Two machines on the same network talk directly; otherwise they go through the gateway. Getting the mask wrong sends traffic to the wrong place, and produces failures that only affect some destinations.

## How

A /n prefix leaves 32 − n bits for hosts: **2^(32−n) − 2** usable addresses.

| Prefix | Mask | Block size | Hosts |
|---|---|---|---|
| /24 | 255.255.255.0 | 256 | 254 |
| /25 | 255.255.255.128 | 128 | 126 |
| /26 | 255.255.255.192 | 64 | 62 |
| /27 | 255.255.255.224 | 32 | 30 |

Example: 192.168.10.77/26. Blocks of 64: 0, 64, 128… 77 falls in block **64**. Network 192.168.10.64, broadcast .127, hosts .65 to .126.

## When

When designing an addressing plan, and as soon as a computer reaches some local machines but not others.

## Risks

A mask that is too wide on a computer (/16 instead of /24) makes it believe remote machines are local: it can no longer reach them at all.

## Alternatives

\`ipcalc 192.168.10.77/26\` on Linux, or a spreadsheet, confirm the calculation; being able to do it in your head remains useful in front of a device.`,
      },
      'passerelle-et-routes': {
        title: 'Gateway and routing table',
        objectives: ['Apply the longest prefix rule', 'Read a Linux and a Windows routing table'],
        contentMd: `## Why

A host chooses the way out for each packet from its routing table. When a route is missing or wrong, the symptom is misleading: “the Internet works but not the VPN”, or the other way round.

## How

Rule: among the routes containing the destination, **the most specific (longest prefix) wins**; the default route (0.0.0.0/0) is only a last resort.

\`\`\`
ip route                       (Linux)
ip route get 10.20.5.9         (which route for this address?)
route print -4                 (Windows)
Find-NetRoute -RemoteIPAddress 10.20.5.9
\`\`\`

With \`10.0.0.0/8 via 10.1.1.1\` and \`10.20.0.0/16 via 10.1.1.254\`, a packet to 10.20.5.9 leaves through 10.1.1.254.

## When

As soon as one specific destination is unreachable while the rest works.

## Risks

Adding a second default route (two adapters, two gateways) makes routing unpredictable. A route added by hand disappears at reboot unless it is made persistent.

## Alternatives

\`traceroute\` (or \`tracert\`) shows the path actually taken, which confirms your reading of the table.`,
      },
      'vlan-et-trunk': {
        title: 'VLANs: separating without recabling',
        objectives: ['Tell an access port from a trunk port', 'Explain why two VLANs need a router to talk to each other'],
        contentMd: `## Why

Computers, phones, guests and servers do not have the same security needs. VLANs separate them on the same switches: each VLAN is a distinct local network, with its own broadcast domain.

## How

| Port | Role | 802.1Q tag |
|---|---|---|
| Access | connects a computer to **one** VLAN | none on the computer side |
| Trunk | links two switches or a router, carries **several** VLANs | yes, except the native VLAN |

For a computer in VLAN 10 to reach a server in VLAN 20, you need inter-VLAN routing (router, firewall or layer 3 switch), which also becomes the place where you filter.

## When

To separate uses: guests, telephony, administration, servers.

## Risks

A trunk that allows every VLAN by default spreads them everywhere. The untagged native VLAN is a classic source of mistakes and attacks: set it to an unused VLAN and limit the list of allowed VLANs.

## Alternatives

For a small site, a guest Wi-Fi network isolated by the router provides a similar service, with no VLAN to administer.`,
      },
      'boucles-et-stp': {
        title: 'Loops and Spanning Tree',
        objectives: ['Recognise a broadcast storm', 'Protect access ports with BPDU Guard'],
        contentMd: `## Why

A cable plugged between two sockets in the same office can bring down a whole floor: broadcast frames loop endlessly, switches saturate, nothing gets through any more.

## How

Symptoms: all the LEDs blinking together, switch CPUs at 100%, MAC address tables changing constantly.

**Spanning Tree** (RSTP preferably) elects a root switch and blocks the redundant paths; a blocked port takes over if a link goes down.

On ports meant for computers:

\`\`\`
spanning-tree portfast
spanning-tree bpduguard enable
\`\`\`

A port that receives a Spanning Tree frame (so a switch or a loop) shuts down immediately, instead of blocking the whole network.

## When

On any network with more than one switch, and as soon as a backup link is added.

## Risks

Disabling Spanning Tree “to make computers start faster” leaves the network exposed to the first cabling mistake. Choose the root yourself (the core switch), otherwise the oldest one may end up being it.

## Alternatives

Link aggregation (LACP) uses several cables between two devices as a single link, with no loop.`,
      },
    },
  },

  'reseau-services': {
    title: 'Networking: DHCP, DNS and firewalls',
    summary: 'Run and troubleshoot the services everything else depends on, filter without cutting yourself off, and read a packet capture.',
    modules: ['Core services', 'Filtering and observing'],
    lessons: {
      'dhcp-et-relais': {
        title: 'DHCP: the exchange, scopes and relay',
        objectives: ['Describe the four DORA steps', 'Configure a DHCP relay for a new VLAN'],
        contentMd: `## Why

A computer that gets no DHCP reply takes a 169.254.x.x address and can no longer reach anything. The causes are few and quick to check.

## How

**DORA** exchange: Discover (broadcast), Offer, Request, Ack. Broadcasts do not cross routers: for a VLAN with no DHCP server, the router must **relay** to the server.

\`\`\`
interface Vlan30
 ip helper-address 10.0.0.10
\`\`\`

On the server, one **scope** per network, with gateway and DNS. The server picks the scope from the relay's address.

Checklist when a VLAN receives nothing: relay configured? scope created and activated? free addresses? firewall between the relay and the server (UDP 67/68)?

## When

When creating each VLAN, and for any 169.254.x.x address.

## Risks

A rogue DHCP server (a router plugged in by mistake) hands out wrong gateways: DHCP snooping on the switches prevents it.

## Alternatives

Servers and network equipment keep fixed addresses, or DHCP reservations, so they do not depend on the service at boot.`,
      },
      'dns-zones-ttl': {
        title: 'DNS: zones, records and TTL',
        objectives: ['Choose the right record type', 'Prepare an address change with the TTL'],
        contentMd: `## Why

A badly prepared DNS change leaves some clients on the old address for hours: those of the **TTL**, the time resolvers keep the answer.

## How

| Type | Role |
|---|---|
| A / AAAA | name → IPv4 / IPv6 address |
| CNAME | alias to another name (never at the domain apex) |
| MX | mail servers |
| TXT | proofs of ownership, SPF, DMARC |
| PTR | address → name (reverse zone) |

Before a migration: lower the TTL (for example to 300 s) **at least one old TTL in advance**, change the address, check, then raise the TTL again.

\`\`\`bash
dig +noall +answer www.exemple.fr          # the remaining TTL is shown
dig @ns1.exemple.fr www.exemple.fr         # answer from the authoritative server
\`\`\`

## When

Before any server or provider migration.

## Risks

Comparing your own resolver's answer with the authoritative server's avoids concluding too quickly that “DNS is not up to date”.

## Alternatives

For an instant switchover, a load balancer or a floating IP address avoids depending on DNS caches.`,
      },
      'pare-feu-a-etats': {
        title: 'Write firewall rules without cutting yourself off',
        objectives: ['Explain connection tracking in a stateful firewall', 'Change rules remotely with an automatic rollback'],
        contentMd: `## Why

One rule too many and the service is exposed; one rule too few and the administrator loses their SSH connection to the remote server.

## How

A **stateful** firewall automatically allows the replies of a connection it let open: you only write the “opening” direction.

\`\`\`bash
# nftables: default "drop" policy, only open what is needed
nft add rule inet filter input ct state established,related accept
nft add rule inet filter input tcp dport 22 ip saddr 10.0.0.0/24 accept
nft add rule inet filter input tcp dport 443 accept
\`\`\`

Remotely, plan the rollback **before** applying:

\`\`\`bash
nft list ruleset > /root/regles-ok.nft
echo 'nft -f /root/regles-ok.nft' | at now + 5 minutes   # cancelled if all is well
\`\`\`

## When

Every time a service is opened, and during the quarterly rule review.

## Risks

Applying a “drop” policy before allowing SSH cuts the session. An “any any” rule added for a test often stays for years.

## Alternatives

On Windows, \`New-NetFirewallRule\` with a profile and a precise remote address; on a company firewall, rules go through a reviewed request.`,
      },
      'capture-tcpdump': {
        title: 'Read a packet capture',
        objectives: ['Capture only the useful traffic', 'Tell silent filtering, refusal and a missing service apart'],
        contentMd: `## Why

When everyone blames someone else (“it's the network”, “it's the application”), a capture settles it: you see what goes out, what comes back, and what does not.

## How

\`\`\`bash
sudo tcpdump -ni eth0 host 10.0.2.15 and tcp port 5432 -c 50
\`\`\`

| You see | Conclusion |
|---|---|
| SYN, then nothing | packet silently filtered (firewall “drop”) or missing return route |
| SYN, then RST | the machine answers: no service on this port, or explicit refusal |
| SYN, SYN-ACK, ACK then data | the network is fine: look at the application |
| Repeated retransmissions | losses on the path |

Capture **on both sides** if possible: a packet that leaves one side and does not arrive on the other locates the problem.

## When

When simple tests (ping, open port) are not enough to conclude.

## Risks

A capture contains users' data (clear-text passwords, cookies): limit it to the useful traffic, keep it for a short time, do not share it carelessly.

## Alternatives

Wireshark reads the saved file (\`-w capture.pcap\`) and decodes the protocols; \`ss -tni\` gives retransmission counters without a capture.`,
      },
      'mtu-tunnel': {
        title: 'Case: the VPN works, except for large pages',
        objectives: ['Recognise an MTU problem', 'Choose between lowering the MTU and adjusting the MSS'],
        contentMd: `## Why

Ping works, small pages load, but large transfers and some HTTPS connections freeze. The first reflex (restart, blame DNS) leads nowhere.

## How

A tunnel adds headers: the usable size drops below 1,500 bytes. Large packets marked “don't fragment” are lost if the ICMP “fragmentation needed” messages are filtered along the way.

Measure the size that gets through:

\`\`\`
ping -M do -s 1472 10.20.0.5     (Linux: 1472 + 28 = 1500)
ping -f -l 1472 10.20.0.5        (Windows)
\`\`\`

Reduce until it gets through, then fix:

- lower the MTU of the tunnel interface;
- or adjust the TCP MSS on the router (\`tcp adjust-mss 1360\`, or in nftables \`tcp option maxseg size set rt mtu\`).

## When

For any “small exchanges work, large ones do not” symptom, especially through a VPN.

## Risks

Blocking all ICMP “for security” breaks MTU discovery: let at least the “destination unreachable” messages through.

## Alternatives

Recent VPNs (WireGuard) set a cautious MTU by default; the problem mostly comes back with stacked tunnels.`,
      },
    },
  },
};

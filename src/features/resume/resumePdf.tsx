import {
  Document,
  Font,
  Image,
  Link,
  Page,
  Text,
  View,
  pdf,
} from "@react-pdf/renderer";
// Self-hosted fonts (Vite copies them into the build; no Google Fonts request).
import ps400 from "@fontsource/public-sans/files/public-sans-latin-400-normal.woff?url";
import ps400i from "@fontsource/public-sans/files/public-sans-latin-400-italic.woff?url";
import ps500 from "@fontsource/public-sans/files/public-sans-latin-500-normal.woff?url";
import ps600 from "@fontsource/public-sans/files/public-sans-latin-600-normal.woff?url";
import bg700 from "@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff?url";
import bg800 from "@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff?url";

export type ResumeData = {
  theme: number;
  photo: string;
  name: string;
  headline: string;
  profile: string;
  phone: string;
  email: string;
  location: string;
  links: { label: string; url: string }[];
  edu: { degree: string; school: string; date: string }[];
  proj: { title: string; sub: string; role: string; bullets: string }[];
  skills: { group: string; items: string }[];
  soft: string;
};
type Theme = readonly string[]; // [ink, accent, tone]

Font.register({
  family: "Public Sans",
  fonts: [
    { src: ps400, fontWeight: 400 },
    { src: ps400i, fontWeight: 400, fontStyle: "italic" },
    { src: ps500, fontWeight: 500 },
    { src: ps600, fontWeight: 600 },
  ],
});
Font.register({
  family: "Bricolage Grotesque",
  fonts: [
    { src: bg700, fontWeight: 700 },
    { src: bg800, fontWeight: 800 },
  ],
});
// Never split words with hyphens: it looks wrong on names, emails and URLs.
Font.registerHyphenationCallback((word) => [word]);

/** The sheet is A4 wide (793.7 CSS px = 595.28 pt), so 1 CSS px = 0.75 pt. */
const px = (n: number) => n * 0.75;

const split = (value: string) =>
  value
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
const href = (value: string) => {
  const url = value.trim();
  if (!url) return "";
  return /^https?:\/\//i.test(url)
    ? url
    : `https://${url.replace(/^[a-z]+:\/\//i, "")}`;
};

function mix(a: string, b: string, pctA: number) {
  const n = (h: string) =>
    [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [ar, ag, ab] = n(a);
  const [br, bgc, bb] = n(b);
  const m = (x: number, y: number) =>
    Math.round((x * pctA + y * (100 - pctA)) / 100);
  return `#${[m(ar, br), m(ag, bgc), m(ab, bb)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const LINE = "#dde1e8";
const MUTED = "#5e6b7e";
const BODY = "#16233b";
const SIDEBAR_W = "30%";
const SIDEBAR_PT = 595.28 * 0.3; // A4 width × 30%

function SideHeading({
  children,
  accent,
}: {
  children: string;
  accent: string;
}) {
  return (
    <Text
      style={{
        fontFamily: "Bricolage Grotesque",
        fontWeight: 700,
        fontSize: px(15),
        color: accent,
        letterSpacing: px(15) * 0.02,
        marginBottom: px(12),
      }}
    >
      {children}
    </Text>
  );
}

function MainHeading({ children }: { children: string }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        marginBottom: px(16),
      }}
      minPresenceAhead={60}
    >
      <Text
        style={{
          fontFamily: "Bricolage Grotesque",
          fontWeight: 700,
          fontSize: px(21),
          color: BODY,
          marginRight: px(14),
        }}
      >
        {children}
      </Text>
      <View style={{ flexGrow: 1, height: px(2), backgroundColor: LINE }} />
    </View>
  );
}

function Pill({
  children,
  style,
}: {
  children: string;
  style: Record<string, unknown>;
}) {
  return <Text style={{ borderRadius: 99, ...style }}>{children}</Text>;
}

function ResumePdf({ data, theme }: { data: ResumeData; theme: Theme }) {
  const [ink, accent, tone] = theme;
  const words = data.name.trim().split(/\s+/).filter(Boolean);
  const first = words.slice(0, -1).join(" ");
  const last = words.slice(-1)[0] || "";
  const initials =
    words
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?";
  const skills = data.skills.filter((s) => s.group.trim() || s.items.trim());
  const links = data.links.filter((l) => l.label.trim());
  const proj = data.proj.filter((p) => p.title || p.bullets);
  const edu = data.edu.filter((e) => e.degree || e.school);
  const soft = split(data.soft);
  const chipBg = mix(ink, "#ffffff", 72);
  const badgeBg = mix(tone, "#ffffff", 14);
  const hasContact = data.phone || data.email || data.location;
  const photoSize = px(150);

  const contactRow = (label: string, value: string, link?: string) => (
    <View key={label} style={{ marginBottom: px(10) }}>
      <Text style={{ color: "#9fb0c8", fontSize: px(12) }}>{label}</Text>
      {link ? (
        <Link
          src={link}
          style={{ color: "#e8ecf3", fontSize: px(14), textDecoration: "none" }}
        >
          {value}
        </Link>
      ) : (
        <Text style={{ color: "#e8ecf3", fontSize: px(14) }}>{value}</Text>
      )}
    </View>
  );

  return (
    <Document
      title={`${data.name.trim() || "Resume"} – Resume`}
      author={data.name.trim() || undefined}
    >
      <Page
        size="A4"
        style={{
          fontFamily: "Public Sans",
          color: BODY,
          fontSize: px(15),
          lineHeight: 1.6,
          paddingTop: px(34),
          paddingBottom: px(34),
          paddingLeft: SIDEBAR_PT + px(36),
          paddingRight: px(36),
        }}
      >
        {/* Sidebar colour band, repeated on every page */}
        <View
          fixed
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            bottom: 0,
            width: SIDEBAR_W,
            backgroundColor: ink,
          }}
        />

        {/* Sidebar content (first page) */}
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: SIDEBAR_W,
            paddingTop: px(40),
            paddingHorizontal: px(30),
          }}
        >
          <View
            style={{
              width: photoSize,
              height: photoSize,
              borderRadius: photoSize / 2,
              borderWidth: px(4),
              borderColor: accent,
              overflow: "hidden",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: px(32),
            }}
          >
            {data.photo ? (
              <Image
                src={data.photo}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              <Text
                style={{
                  fontFamily: "Bricolage Grotesque",
                  fontWeight: 800,
                  fontSize: px(40),
                  color: accent,
                  lineHeight: 1,
                }}
              >
                {initials}
              </Text>
            )}
          </View>

          {hasContact ? (
            <View style={{ marginBottom: px(22) }}>
              <SideHeading accent={accent}>Contact</SideHeading>
              {data.phone
                ? contactRow(
                    "Phone",
                    data.phone,
                    `tel:${data.phone.replace(/\s/g, "")}`,
                  )
                : null}
              {data.email
                ? contactRow("Email", data.email, `mailto:${data.email}`)
                : null}
              {data.location ? contactRow("Location", data.location) : null}
            </View>
          ) : null}

          {links.length > 0 ? (
            <View style={{ marginBottom: px(32) }}>
              <SideHeading accent={accent}>Find me online</SideHeading>
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                {links.map((l, i) => {
                  const pill = {
                    color: "#ffffff",
                    fontSize: px(13),
                    fontWeight: 500,
                    lineHeight: 1.2,
                    paddingVertical: px(6),
                    paddingHorizontal: px(14),
                    borderWidth: px(1),
                    borderColor: mix("#ffffff", ink, 30),
                    marginRight: px(8),
                    marginBottom: px(8),
                    textDecoration: "none" as const,
                  };
                  const url = href(l.url);
                  return url ? (
                    <Link
                      key={i}
                      src={url}
                      style={{ ...pill, borderRadius: 99 }}
                    >
                      {l.label}
                    </Link>
                  ) : (
                    <Pill key={i} style={pill}>
                      {l.label}
                    </Pill>
                  );
                })}
              </View>
            </View>
          ) : null}

          {skills.length > 0 ? (
            <View>
              <SideHeading accent={accent}>Technical skills</SideHeading>
              {skills.map((s, i) => (
                <View key={i} style={{ marginBottom: px(13) }}>
                  <Text
                    style={{
                      color: "#ffffff",
                      fontSize: px(13),
                      fontWeight: 600,
                      marginBottom: px(7),
                    }}
                  >
                    {s.group}
                  </Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                    {split(s.items).map((skill) => (
                      <Pill
                        key={skill}
                        style={{
                          color: "#e8ecf3",
                          fontSize: px(12),
                          lineHeight: 1.2,
                          backgroundColor: chipBg,
                          paddingVertical: px(5),
                          paddingHorizontal: px(10),
                          marginRight: px(6),
                          marginBottom: px(6),
                          borderRadius: px(5),
                        }}
                      >
                        {skill}
                      </Pill>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* Main column */}
        <View>
          {data.name.trim() ? (
            <View>
              {first ? (
                <Text
                  style={{
                    fontFamily: "Bricolage Grotesque",
                    fontWeight: 800,
                    fontSize: px(52.8),
                    lineHeight: 0.95,
                    letterSpacing: -px(52.8) * 0.03,
                    color: BODY,
                  }}
                >
                  {first}
                </Text>
              ) : null}
              <Text
                style={{
                  fontFamily: "Bricolage Grotesque",
                  fontWeight: 800,
                  fontSize: px(52.8),
                  lineHeight: 0.95,
                  letterSpacing: -px(52.8) * 0.03,
                  color: tone,
                }}
              >
                {last}
              </Text>
            </View>
          ) : (
            <Text
              style={{
                fontFamily: "Bricolage Grotesque",
                fontWeight: 800,
                fontSize: px(52.8),
                lineHeight: 0.95,
                color: "#9aa4b3",
              }}
            >
              Your name
            </Text>
          )}
          {data.headline ? (
            <Text style={{ marginTop: px(24), fontSize: px(16), color: MUTED }}>
              {data.headline}
            </Text>
          ) : null}

          {data.profile.trim() ? (
            <View style={{ marginTop: px(26) }}>
              <MainHeading>Profile</MainHeading>
              <Text>{data.profile}</Text>
            </View>
          ) : null}

          {edu.length > 0 ? (
            <View style={{ marginTop: px(26) }}>
              <MainHeading>Education</MainHeading>
              {edu.map((e, i) => (
                <View
                  key={i}
                  wrap={false}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    marginBottom: px(10),
                  }}
                >
                  <View style={{ flexShrink: 1, paddingRight: px(16) }}>
                    <Text
                      style={{
                        fontFamily: "Bricolage Grotesque",
                        fontWeight: 700,
                        fontSize: px(16),
                        lineHeight: 1.3,
                      }}
                    >
                      {e.degree}
                    </Text>
                    <Text
                      style={{
                        color: MUTED,
                        fontSize: px(13),
                        marginTop: px(2),
                      }}
                    >
                      {e.school}
                    </Text>
                  </View>
                  {e.date ? (
                    <Pill
                      style={{
                        color: tone,
                        backgroundColor: badgeBg,
                        fontWeight: 600,
                        fontSize: px(12),
                        lineHeight: 1.2,
                        paddingVertical: px(5),
                        paddingHorizontal: px(12),
                      }}
                    >
                      {e.date}
                    </Pill>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          {proj.length > 0 ? (
            <View style={{ marginTop: px(26) }}>
              <MainHeading>Projects &amp; experience</MainHeading>
              {proj.map((p, i) => {
                const bullets = p.bullets
                  .split("\n")
                  .map((l) => l.trim())
                  .filter(Boolean);
                return (
                  <View
                    key={i}
                    wrap={false}
                    style={{
                      backgroundColor: "#fffdf6",
                      borderWidth: px(1),
                      borderColor: "#eadfc4",
                      paddingTop: px(24),
                      paddingHorizontal: px(26),
                      paddingBottom: px(32),
                      marginTop: px(4),
                      marginBottom: px(20),
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: "Bricolage Grotesque",
                        fontWeight: 800,
                        fontSize: px(22),
                        lineHeight: 1.15,
                      }}
                    >
                      {p.title}
                    </Text>
                    {p.sub ? (
                      <Text
                        style={{
                          fontWeight: 600,
                          color: tone,
                          marginTop: px(3),
                          marginBottom: px(3),
                        }}
                      >
                        {p.sub}
                      </Text>
                    ) : null}
                    {p.role ? (
                      <Text
                        style={{
                          fontSize: px(12),
                          color: MUTED,
                          fontStyle: "italic",
                          marginTop: px(3),
                          marginBottom: px(8),
                        }}
                      >
                        {p.role}
                      </Text>
                    ) : null}
                    {bullets.length > 0 ? (
                      <View
                        style={{
                          borderTopWidth: px(2),
                          borderTopStyle: "dashed",
                          borderTopColor: "#d9cca9",
                          paddingTop: px(10),
                        }}
                      >
                        {bullets.map((b, j) => (
                          <View
                            key={j}
                            style={{
                              flexDirection: "row",
                              marginBottom:
                                j === bullets.length - 1 ? 0 : px(9),
                            }}
                          >
                            <View
                              style={{
                                width: px(7),
                                height: px(7),
                                borderRadius: px(2),
                                backgroundColor: accent,
                                marginTop: px(13 * 1.6 * 0.5 - 3.5),
                                marginRight: px(9),
                              }}
                            />
                            <Text style={{ flex: 1, fontSize: px(13) }}>
                              {b}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}

          {soft.length > 0 ? (
            <View style={{ marginTop: px(26) }}>
              <MainHeading>Professional skills</MainHeading>
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                {soft.map((s) => (
                  <Pill
                    key={s}
                    style={{
                      fontSize: px(13),
                      fontWeight: 500,
                      lineHeight: 1.2,
                      borderWidth: px(1.5),
                      borderColor: ink,
                      paddingVertical: px(5),
                      paddingHorizontal: px(14),
                      marginRight: px(8),
                      marginBottom: px(8),
                    }}
                  >
                    {s}
                  </Pill>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </Page>
    </Document>
  );
}

export async function buildResumePdf(data: ResumeData, theme: Theme) {
  return pdf(<ResumePdf data={data} theme={theme} />).toBlob();
}

// Code samples shown in the hero. PHP uses the package directly; Node.js, .NET and React
// use the SDKs in /sdks, which call a running Ommicom server (POST /api/v1/renders).

export interface Snippet { id: string; label: string; file: string; caption: string; code: string }

export const snippets: Snippet[] = [
    {
        id: 'php',
        label: 'PHP',
        file: 'routes/mail.php',
        caption: 'Use the compiler straight from your Laravel app.',
        code: `use Ommicom\\MailBuilder\\MailBuilder;
use Ommicom\\MailBuilder\\Enums\\SlotType;

$doc = MailBuilder::document(subject: 'Welcome aboard');

$doc->append(SlotType::Header, ['brand_name' => 'Ommicom']);
$doc->append(SlotType::Hero, [
    'title'       => 'Hi {{ contact.first_name }}',
    'button_text' => 'Get started',
    'button_url'  => 'https://example.com',
]);

// Inlined, Outlook-safe HTML + plain-text fallback
$html  = MailBuilder::compile($doc);
$plain = MailBuilder::plainText($doc);`,
    },
    {
        id: 'node',
        label: 'Node.js',
        file: 'send-welcome.mjs',
        caption: 'Typed client for any Node.js backend: @ommicom/mail.',
        code: `import { OmmicomMail, slot } from '@ommicom/mail';

const mail = new OmmicomMail({
  baseUrl: 'http://127.0.0.1:8000',
  apiKey: process.env.OMMICOM_API_KEY,
});

const { html, text } = await mail.render({
  subject: 'Welcome aboard',
  slots: [
    slot.header({ brand_name: 'Ommicom' }),
    slot.hero({ title: 'Hi there', button_text: 'Get started' }),
    slot.footer({ company_name: 'Ommicom' }),
  ],
}, { text: true });

// Send with Nodemailer, Resend, SES…`,
    },
    {
        id: 'dotnet',
        label: '.NET',
        file: 'WelcomeEmail.cs',
        caption: 'Render emails from ASP.NET Core or any C# service: Ommicom.Mail.',
        code: `using Ommicom.Mail;

var mail = new OmmicomMailClient(new HttpClient(), new OmmicomOptions
{
    BaseUrl = "http://127.0.0.1:8000",
    ApiKey = Environment.GetEnvironmentVariable("OMMICOM_API_KEY"),
});

var result = await mail.RenderAsync(new EmailDocument
{
    Subject = "Welcome aboard",
    Slots =
    {
        Slot.Header(new { brand_name = "Ommicom" }),
        Slot.Hero(new { title = "Hi there" }),
        Slot.Footer(new { company_name = "Ommicom" }),
    },
}, text: true);

// Send result.Html with MailKit or SmtpClient`,
    },
    {
        id: 'react',
        label: 'React',
        file: 'EmailPreview.tsx',
        caption: 'Live preview inside your React app: @ommicom/mail-react.',
        code: `import { OmmicomProvider, EmailPreview, slot } from '@ommicom/mail-react';

const doc = {
  subject: 'Welcome aboard',
  slots: [
    slot.header({ brand_name: 'Ommicom' }),
    slot.hero({ title: 'Hi there' }),
  ],
};

export function App() {
  return (
    <OmmicomProvider baseUrl="http://127.0.0.1:8000">
      <EmailPreview document={doc} device="mobile" />
    </OmmicomProvider>
  );
}`,
    },
];

const keywords = /\b(use|new|var|const|let|await|async|return|import|from|export|function|record|string|using|object|true|false|null|this)\b/g;

// Small, dependency-free highlighter: comments, strings, keywords, variables.
export function highlight(code: string): string {
    const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const token = /(\/\/[^\n]*)|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)/g;
    let out = '';
    let last = 0;
    for (const match of code.matchAll(token)) {
        out += plain(code.slice(last, match.index));
        out += match[1] ? `<span class="tk-c">${escape(match[1])}</span>` : `<span class="tk-s">${escape(match[2])}</span>`;
        last = (match.index ?? 0) + match[0].length;
    }
    return out + plain(code.slice(last));

    function plain(text: string) {
        return escape(text)
            .replace(keywords, '<span class="tk-k">$1</span>')
            .replace(/(\$[a-zA-Z_]\w*)/g, '<span class="tk-v">$1</span>')
            .replace(/\b([A-Z][A-Za-z]+)(?=::|\b)/g, '<span class="tk-t">$1</span>');
    }
}

// The docs: every page, in sidebar order. Content lives in /docs/guide/*.md.
import introduction from '../../docs/guide/introduction.md';
import quickstart from '../../docs/guide/quickstart.md';
import install from '../../docs/guide/install.md';
import configuration from '../../docs/guide/configuration.md';
import selfHosting from '../../docs/guide/self-hosting.md';
import upgrading from '../../docs/guide/upgrading.md';
import buildingEmails from '../../docs/guide/building-emails.md';
import slotTypes from '../../docs/guide/slot-types.md';
import mergeTags from '../../docs/guide/merge-tags.md';
import personalization from '../../docs/guide/personalization.md';
import brandKit from '../../docs/guide/brand-kit.md';
import crm from '../../docs/guide/crm-integration.md';
import importing from '../../docs/guide/importing.md';
import feedBlocks from '../../docs/guide/feed-blocks.md';
import customSlots from '../../docs/guide/custom-slots.md';
import editor from '../../docs/guide/editor.md';
import slotSchema from '../../docs/guide/slot-schema.md';
import filament from '../../docs/guide/filament.md';
import filamentField from '../../docs/guide/filament-field.md';
import audits from '../../docs/guide/audits.md';
import sending from '../../docs/guide/sending.md';
import restApi from '../../docs/guide/rest-api.md';
import sdkNode from '../../docs/guide/sdk-node.md';
import sdkReact from '../../docs/guide/sdk-react.md';
import sdkDotnet from '../../docs/guide/sdk-dotnet.md';
import sdkPhp from '../../docs/guide/sdk-php.md';
import security from '../../docs/guide/security.md';
import embedding from '../../docs/guide/embedding.md';
import ai from '../../docs/guide/ai.md';
import performance from '../../docs/guide/performance.md';
import testing from '../../docs/guide/testing.md';

export interface DocPage { slug: string; title: string; description: string; group: string; source: string }

const groups: [string, [string, string, string, string][]][] = [
    ['Get started', [
        ['introduction', 'Introduction', 'Build, check and send emails that render everywhere.', introduction],
        ['quickstart', 'Quickstart', 'Your first email in five minutes.', quickstart],
    ]],
    ['Install and run', [
        ['install', 'Install', 'Every way to set up Ommicom Mail, on each OS.', install],
        ['configuration', 'Configuration', 'Defaults every email uses.', configuration],
        ['self-hosting', 'Self-hosting the API', 'Run the REST API for other stacks.', selfHosting],
        ['performance', 'Performance and offline', 'Low memory, caching, load limits, no internet.', performance],
        ['upgrading', 'Upgrading', 'Move between major versions.', upgrading],
    ]],
    ['Build emails', [
        ['building-emails', 'Build and compile', 'Slots in, inlined HTML out.', buildingEmails],
        ['slot-types', 'Block types', 'The 31 built-in blocks.', slotTypes],
        ['personalization', 'Personalization', 'Preview as a contact, show blocks to some, repeat for each item.', personalization],
        ['crm-integration', 'Send from your CRM', 'Scoped API keys, webhooks, test sends and inbox previews.', crm],
        ['brand-kit', 'Brand kit', 'Colours, logo and footer set once; locked blocks, dark mode, shortcuts.', brandKit],
        ['merge-tags', 'Merge tags', 'Personalise with filters and conditions.', mergeTags],
        ['importing', 'Import HTML and MJML', 'Turn existing templates into blocks.', importing],
        ['feed-blocks', 'Feed blocks', 'RSS and JSON feeds at render time.', feedBlocks],
        ['custom-slots', 'Custom blocks', 'Register your own block types.', customSlots],
    ]],
    ['Editor', [
        ['editor', 'Drag-and-drop editor', 'The <ommicom-mail-editor> web component.', editor],
        ['embedding', 'Embed anywhere', 'iframe, embed.js or the web component.', embedding],
        ['ai', 'Write with AI', 'Any chat app, a local model or your own key. Plus the skill.', ai],
        ['slot-schema', 'Slot schema', 'How editors learn the blocks and fields.', slotSchema],
        ['filament', 'Filament builder', 'Blocks in a Filament form.', filament],
        ['filament-field', 'Filament editor field', 'The editor inside Filament.', filamentField],
    ]],
    ['Check and send', [
        ['audits', 'Pre-send audits', 'Score an email before it goes out.', audits],
        ['sending', 'Sending', 'TemplateMailable, unsubscribe headers and CID images.', sending],
    ]],
    ['API and SDKs', [
        ['rest-api', 'REST API', 'Endpoints, payloads and errors.', restApi],
        ['sdk-node', 'Node.js', '@ommicom/mail', sdkNode],
        ['sdk-react', 'React', '@ommicom/mail-react', sdkReact],
        ['sdk-dotnet', '.NET', 'Ommicom.Mail', sdkDotnet],
        ['sdk-php', 'PHP client', 'ommicom/mail-client', sdkPhp],
    ]],
    ['Reference', [
        ['security', 'Security', 'What the compiler allows, and why.', security],
        ['testing', 'Testing', 'Run the checks for each part of the repo.', testing],
    ]],
];

export const pages: DocPage[] = groups.flatMap(([group, items]) =>
    items.map(([slug, title, description, source]) => ({ slug, title, description, group, source })));

export const sections = groups.map(([group]) => ({ group, pages: pages.filter((p) => p.group === group) }));

export const findPage = (slug: string) => pages.find((p) => p.slug === slug) ?? pages[0];

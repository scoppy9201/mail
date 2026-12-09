/**
 * React bindings for Ommicom Mail.
 *
 *   <OmmicomProvider baseUrl="http://127.0.0.1:8000">
 *     <EmailPreview document={doc} />
 *   </OmmicomProvider>
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { OmmicomMail, OmmicomError, type AuditReport, type ClientOptions, type EmailDocument } from '@ommicom/mail';

export * from '@ommicom/mail';

const ClientContext = createContext<OmmicomMail | null>(null);

/** Makes one client available to the hooks and components below it. */
export function OmmicomProvider({ children, ...options }: ClientOptions & { children: ReactNode }) {
    const { baseUrl, apiKey, timeoutMs } = options;
    const client = useMemo(() => new OmmicomMail({ baseUrl, apiKey, timeoutMs, fetch: options.fetch }), [baseUrl, apiKey, timeoutMs, options.fetch]);
    return <ClientContext.Provider value={client}>{children}</ClientContext.Provider>;
}

/** The client from the nearest provider, or a default one for http://127.0.0.1:8000. */
export function useOmmicom(): OmmicomMail {
    const client = useContext(ClientContext);
    return useMemo(() => client ?? new OmmicomMail(), [client]);
}

export interface AsyncState<T> {
    data: T | undefined;
    error: OmmicomError | undefined;
    loading: boolean;
}

/** Runs `run` whenever `document` changes (debounced), dropping results that arrive out of order. */
function useDocumentRequest<T>(document: EmailDocument | null | undefined, run: (doc: EmailDocument) => Promise<T>, debounceMs: number): AsyncState<T> {
    const [state, setState] = useState<AsyncState<T>>({ data: undefined, error: undefined, loading: !!document });
    const latest = useRef(0);
    const key = document ? JSON.stringify(document) : '';

    useEffect(() => {
        if (!document) {
            setState({ data: undefined, error: undefined, loading: false });
            return;
        }
        const id = ++latest.current;
        setState((s) => ({ ...s, loading: true }));
        const timer = setTimeout(() => {
            run(document).then(
                (data) => id === latest.current && setState({ data, error: undefined, loading: false }),
                (error: OmmicomError) => id === latest.current && setState({ data: undefined, error, loading: false }),
            );
        }, debounceMs);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, debounceMs]);

    return state;
}

/** Render a document to HTML. Re-renders when the document changes. */
export function useRenderedEmail(document: EmailDocument | null | undefined, options: { text?: boolean; debounceMs?: number } = {}) {
    const client = useOmmicom();
    return useDocumentRequest(document, (doc) => client.render(doc, { text: options.text }), options.debounceMs ?? 250);
}

/** Run the pre-send checks on a document. */
export function useEmailAudit(document: EmailDocument | null | undefined, options: { debounceMs?: number } = {}): AsyncState<AuditReport> {
    const client = useOmmicom();
    return useDocumentRequest(document, (doc) => client.audit(doc), options.debounceMs ?? 500);
}

export interface EmailPreviewProps {
    document: EmailDocument;
    /** `desktop` (default) or `mobile` width. */
    device?: 'desktop' | 'mobile';
    height?: number | string;
    className?: string;
    style?: CSSProperties;
    /** Shown while the first render is loading. */
    fallback?: ReactNode;
    onError?: (error: OmmicomError) => void;
}

/** A sandboxed iframe showing the rendered email exactly as it will be sent. */
export function EmailPreview({ document, device = 'desktop', height = 640, className, style, fallback = null, onError }: EmailPreviewProps) {
    const { data, error, loading } = useRenderedEmail(document);

    useEffect(() => {
        if (error) onError?.(error);
    }, [error, onError]);

    if (!data && loading) return <>{fallback}</>;
    if (error && !data) return <div role="alert" className={className}>{error.message}</div>;

    return (
        <iframe
            title={document.subject || 'Email preview'}
            srcDoc={data?.html ?? ''}
            sandbox=""
            className={className}
            style={{ width: device === 'mobile' ? 375 : '100%', maxWidth: '100%', height, border: 0, display: 'block', margin: '0 auto', ...style }}
        />
    );
}

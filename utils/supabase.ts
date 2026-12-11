import { createClient } from '@supabase/supabase-js';
import { createBrowserClient } from '@supabase/ssr';

export const OFFLINE_WRITE_BLOCKED_EVENT = 'kalan-offline-write-blocked';
export const OFFLINE_WRITE_MESSAGE =
	'Connexion Internet requise pour enregistrer. Vérifiez votre connexion puis réessayez.';

let lastOfflineAlertTimestamp = 0;

export function notifyOfflineWriteBlocked(customMessage?: string) {
	if (typeof window === 'undefined') return;
	const now = Date.now();
	// Éviter le spam si plusieurs requêtes échouent en même temps
	if (now - lastOfflineAlertTimestamp < 800) return;
	lastOfflineAlertTimestamp = now;
	window.dispatchEvent(
		new CustomEvent(OFFLINE_WRITE_BLOCKED_EVENT, {
			detail: { message: customMessage || OFFLINE_WRITE_MESSAGE },
		})
	);
}

export function isNetworkFailureError(error: unknown): boolean {
	if (!error) return false;
	const msg = String(
		(error as any)?.message || (error as any)?.details || error
	).toLowerCase();
	const code = String((error as any)?.code || '').toUpperCase();
	return (
		code === 'OFFLINE_WRITE_BLOCKED' ||
		msg.includes('failed to fetch') ||
		msg.includes('networkerror') ||
		msg.includes('network request failed') ||
		msg.includes('load failed') ||
		msg.includes('err_internet_disconnected') ||
		msg.includes('connexion internet requise')
	);
}

// Intercepteur global côté navigateur :
// - Autorise toutes les lectures GET (qui passent par le cache offline si besoin)
// - Bloque proprement toute écriture (POST/PATCH/PUT/DELETE) sur /rest/v1 ou /storage/v1 hors-ligne
//   afin qu'aucune donnée ne reste en attente et qu'un message clair apparaisse immédiatement.
function createOfflineGuardedFetch(): typeof fetch {
	return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		const url =
			typeof input === 'string'
				? input
				: input instanceof URL
					? input.toString()
					: input.url;

		const method = (
			init?.method ||
			(typeof input !== 'string' && !(input instanceof URL) ? input.method : 'GET') ||
			'GET'
		).toUpperCase();

		const isDataMutation =
			(method === 'POST' || method === 'PATCH' || method === 'PUT' || method === 'DELETE') &&
			(url.includes('/rest/v1/') || url.includes('/storage/v1/')) &&
			!url.includes('/rest/v1/rpc/get_');

		if (isDataMutation && typeof navigator !== 'undefined' && !navigator.onLine) {
			notifyOfflineWriteBlocked();
			return new Response(
				JSON.stringify({
					code: 'OFFLINE_WRITE_BLOCKED',
					message: OFFLINE_WRITE_MESSAGE,
					details: 'Mode consultation hors-ligne actif',
				}),
				{
					status: 503,
					statusText: 'Service Unavailable',
					headers: { 'Content-Type': 'application/json' },
				}
			);
		}

		try {
			return await fetch(input, init);
		} catch (err) {
			if (isDataMutation) {
				notifyOfflineWriteBlocked();
				return new Response(
					JSON.stringify({
						code: 'OFFLINE_WRITE_BLOCKED',
						message: OFFLINE_WRITE_MESSAGE,
						details: err instanceof Error ? err.message : 'Erreur réseau',
					}),
					{
						status: 503,
						statusText: 'Service Unavailable',
						headers: { 'Content-Type': 'application/json' },
					}
				);
			}
			throw err;
		}
	};
}

// Initialisation paresseuse du client Supabase pour éviter les erreurs
// d'importation pendant la pré-génération quand les variables d'environnement
// ne sont pas disponibles. Le Proxy crée le client à la première utilisation.
let _client: ReturnType<typeof createClient> | null = null;

function ensureClient() {
	if (_client) return _client;
	const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
	const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
	if (!supabaseUrl || !supabaseAnonKey) {
		throw new Error(
			'Supabase env vars missing: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set'
		);
	}
	if (typeof window !== 'undefined') {
		_client = createBrowserClient(supabaseUrl, supabaseAnonKey, {
			auth: {
				persistSession: true,
				autoRefreshToken: true,
				storage: window.localStorage,
			},
			global: {
				fetch: createOfflineGuardedFetch(),
			},
		});
	} else {
		_client = createClient(supabaseUrl, supabaseAnonKey);
	}
	return _client;
}

export const supabase: any = new Proxy(
	{},
	{
		get(_, prop) {
			const client = ensureClient();
			// @ts-ignore
			return client[prop];
		},
		apply(_, thisArg, args) {
			const client = ensureClient();
			// @ts-ignore
			return (client as any).apply(thisArg, args);
		},
	}
);

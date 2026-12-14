/// <reference path="../.astro/types.d.ts" />

interface ImportMetaEnv {
  readonly PUBLIC_ADSENSE_PUBLISHER_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

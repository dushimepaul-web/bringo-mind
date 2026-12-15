// Libellés français des catégories du coffre-fort (enum du backend).
import type { VaultCategory } from './services/vault.service';

export const VAULT_LABEL: Record<VaultCategory, { label: string; icon: string }> = {
  identity: { label: 'Identité', icon: 'badge' },
  health: { label: 'Santé', icon: 'health_and_safety' },
  housing: { label: 'Logement', icon: 'home' },
  insurance: { label: 'Assurance', icon: 'verified_user' },
  warranty: { label: 'Garantie', icon: 'workspace_premium' },
  receipt: { label: 'Reçu', icon: 'receipt_long' },
  travel: { label: 'Voyage', icon: 'flight' },
  education: { label: 'Études', icon: 'school' },
  other: { label: 'Autre', icon: 'folder' },
};

export const vaultLabel = (category: string) => VAULT_LABEL[category as VaultCategory] ?? VAULT_LABEL.other;

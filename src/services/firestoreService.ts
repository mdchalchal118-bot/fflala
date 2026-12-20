import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type DocumentSnapshot,
  type Query,
  type QuerySnapshot,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../firebase/config';
import type {
  AdminNotification,
  AdminUser,
  BannerSlideItem,
  Category,
  CmsStateSnapshot,
  ContactMessage,
  GloryPackage,
  ManagedFile,
  Order,
  OrderStatus,
  OrderTracker,
  OrderType,
  PaymentSettings,
  PaymentSmsClaim,
  PaymentSmsProvider,
  PaymentSmsRecord,
  SecurePayApiMode,
  SecurePayPublicConfig,
  SecurePaySecretConfig,
  ServiceCategoryCard,
  Tool,
  TopupProduct,
  WebsitePublicSettings,
} from '../types';
import { computePaymentClaimHash, normalizeTrxId } from '../utils/paymentSmsParser';
import {
  formatBytes,
  generateOrderCode,
  MAX_INLINE_TEXT_BYTES,
  sanitizeId,
  sanitizeString,
  slugify,
  TEXT_INLINE_EXTENSIONS,
  validateUploadFile,
} from '../utils/validation';
import {
  DEFAULT_BACKGROUND_MUSIC,
  DEFAULT_BANNER_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PUBLIC_SETTINGS,
  DEFAULT_SECUREPAY_PUBLIC,
  normalizePaymentSettings,
  normalizeSecurePayPublic,
} from './seedData';

export async function verifyFirebaseLiveConnection(): Promise<{
  ok: boolean;
  latencyMs: number;
  error?: string;
}> {
  const started = Date.now();
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { ok: false, latencyMs: Date.now() - started, error: msg };
  }
}

async function getDocLive<T>(docRef: DocumentReference<T>): Promise<DocumentSnapshot<T>> {
  try {
    return await getDocFromServer(docRef);
  } catch {
    return await getDoc(docRef);
  }
}

async function getDocsLive<T>(q: Query<T>): Promise<QuerySnapshot<T>> {
  try {
    return await getDocsFromServer(q);
  } catch {
    return await getDocs(q);
  }
}

// -----------------------------------------------------------------------------
// Categories
// -----------------------------------------------------------------------------
export async function fetchCategories(): Promise<Category[]> {
  try {
    const q = query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(50));
    const snap = await getDocsLive(q);
    return snap.docs.map((d) => d.data() as Category);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function saveCategory(
  input: Omit<Category, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(input.id || input.name);
  const path = `categories/${id}`;
  try {
    const payload = {
      id,
      name: sanitizeString(input.name, 60),
      slug: slugify(input.slug || input.name),
      description: sanitizeString(input.description || '', 300),
      sortOrder: Number(input.sortOrder) || 0,
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    };
    if (isNew) {
      await setDoc(doc(db, 'categories', id), payload);
    } else {
      await updateDoc(doc(db, 'categories', id), payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Tools
// -----------------------------------------------------------------------------
export async function fetchPublicTools(): Promise<Tool[]> {
  try {
    const q = query(
      collection(db, 'tools'),
      where('status', '==', 'PUBLIC'),
      where('isPublished', '==', true),
      limit(60)
    );
    const snap = await getDocsLive(q);
    return snap.docs.map((d) => d.data() as Tool);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tools');
  }
}

export async function fetchAllToolsAdmin(): Promise<Tool[]> {
  try {
    const q = query(collection(db, 'tools'), limit(100));
    const snap = await getDocsLive(q);
    return snap.docs.map((d) => d.data() as Tool);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tools');
  }
}

export async function fetchToolById(toolId: string): Promise<Tool | null> {
  const path = `tools/${toolId}`;
  try {
    const snap = await getDocLive(doc(db, 'tools', toolId));
    return snap.exists() ? (snap.data() as Tool) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveTool(
  input: Omit<Tool, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(input.id || input.name);
  const path = `tools/${id}`;
  try {
    const baseData: Record<string, unknown> = {
      id,
      name: sanitizeString(input.name, 120),
      slug: slugify(input.slug || input.name) || id,
      shortDescription: sanitizeString(input.shortDescription || '', 260),
      description: sanitizeString(input.description || '', 8000),
      features: (input.features || []).map((f) => sanitizeString(f, 200)).filter(Boolean).slice(0, 15),
      installInstructions: sanitizeString(input.installInstructions || '', 4000),
      categoryId: input.categoryId ? sanitizeId(input.categoryId) : '',
      categoryName: sanitizeString(input.categoryName || '', 60),
      version: sanitizeString(input.version || '', 32),
      releaseDate: sanitizeString(input.releaseDate || '', 32),
      fileSize: sanitizeString(input.fileSize || '', 32),
      fileFormat: sanitizeString(input.fileFormat || '', 24),
      thumbnailUrl: sanitizeString(input.thumbnailUrl || '', 150000),
      screenshots: (input.screenshots || []).map((s) => sanitizeString(s, 600)).filter(Boolean).slice(0, 8),
      downloadFileId: sanitizeString(input.downloadFileId || '', 128),
      downloadUrl: sanitizeString(input.downloadUrl || '', 1000),
      downloadLink: sanitizeString(input.downloadLink || '', 1000),
      videoLink: sanitizeString(input.videoLink || '', 1000),
      sourceCodeUrl: sanitizeString(input.sourceCodeUrl || '', 600),
      badgeText: sanitizeString(input.badgeText || '', 40),
      buttonText: sanitizeString(input.buttonText || '', 40),
      detailsLink: sanitizeString(input.detailsLink || '', 600),
      pricingMode: input.pricingMode === 'paid' ? 'paid' : 'free',
      price: input.pricingMode === 'paid' ? Math.max(0, Number(input.price) || 0) : 0,
      currency: sanitizeString(input.currency || 'BDT', 12) || 'BDT',
      sortOrder: Number(input.sortOrder) || 0,
      inStock: input.inStock !== false,
      status: input.status,
      isPublished: Boolean(input.isPublished),
      downloadCount: Math.max(0, Number(input.downloadCount) || 0),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'tools', id), {
        ...baseData,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'tools', id), baseData);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteTool(toolId: string): Promise<void> {
  const path = `tools/${toolId}`;
  try {
    await deleteDoc(doc(db, 'tools', toolId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function incrementToolDownload(toolId: string): Promise<void> {
  const path = `tools/${toolId}`;
  try {
    await updateDoc(doc(db, 'tools', toolId), {
      downloadCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking analytics counter if tool is demo preview not yet persisted
  }
}

// -----------------------------------------------------------------------------
// Managed Files (Firebase Storage + Safe Inline Text Fallback for Spark)
// -----------------------------------------------------------------------------
export async function fetchPublicFiles(): Promise<ManagedFile[]> {
  try {
    const q = query(collection(db, 'files'), where('visibility', '==', 'PUBLIC'), limit(100));
    const snap = await getDocsLive(q);
    return snap.docs.map((d) => d.data() as ManagedFile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'files');
  }
}

export async function fetchAllFilesAdmin(): Promise<ManagedFile[]> {
  try {
    const q = query(collection(db, 'files'), limit(100));
    const snap = await getDocsLive(q);
    return snap.docs.map((d) => d.data() as ManagedFile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'files');
  }
}

export async function fetchFileById(fileId: string): Promise<ManagedFile | null> {
  const path = `files/${fileId}`;
  try {
    const snap = await getDocLive(doc(db, 'files', fileId));
    return snap.exists() ? (snap.data() as ManagedFile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface UploadFileResult {
  fileRecord: ManagedFile;
  usedInlineFallback: boolean;
  notice?: string;
}

export async function uploadManagedFile(params: {
  file: File;
  version: string;
  visibility: 'PUBLIC' | 'PRIVATE';
  toolId?: string;
  onProgress?: (pct: number) => void;
}): Promise<UploadFileResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required before uploading files.');

  const check = validateUploadFile(params.file);
  if (!check.valid || !check.extension) {
    throw new Error(check.error || 'Invalid file.');
  }

  const fileId = sanitizeId(`file-${Date.now()}-${params.file.name.replace(/\.[^.]+$/, '')}`);
  const folder = params.visibility === 'PUBLIC' ? 'public_files' : 'private_files';
  const storagePath = `${folder}/${fileId}/${sanitizeString(params.file.name, 140)}`;

  try {
    // Attempt Firebase Storage upload first
    const storageRef = ref(storage, storagePath);
    const downloadUrl = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, params.file, {
        contentType: params.file.type || 'application/octet-stream',
      });
      const timeoutId = window.setTimeout(() => {
        task.cancel();
        reject(new Error('STORAGE_UNAVAILABLE_OR_TIMEOUT'));
      }, 15000);

      task.on(
        'state_changed',
        (snapshot) => {
          if (snapshot.totalBytes > 0 && params.onProgress) {
            params.onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          }
        },
        (err) => {
          window.clearTimeout(timeoutId);
          reject(err);
        },
        async () => {
          window.clearTimeout(timeoutId);
          try {
            const url = await getDownloadURL(task.snapshot.ref);
            resolve(url);
          } catch (urlErr) {
            reject(urlErr);
          }
        }
      );
    });

    const record: Omit<ManagedFile, 'createdAt' | 'updatedAt'> = {
      id: fileId,
      fileName: sanitizeString(params.file.name, 180),
      extension: check.extension,
      mimeType: sanitizeString(params.file.type || 'application/octet-stream', 120),
      sizeBytes: params.file.size,
      sizeLabel: formatBytes(params.file.size),
      version: sanitizeString(params.version || '1.0.0', 32),
      visibility: params.visibility,
      storageType: 'firebase_storage',
      storagePath,
      downloadUrl,
      toolId: sanitizeString(params.toolId || '', 128),
      uploadedBy: uid,
    };

    await setDoc(doc(db, 'files', fileId), {
      ...record,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return { fileRecord: record as ManagedFile, usedInlineFallback: false };
  } catch (storageErr) {
    // Fallback for text/code files <= 120 KB if Firebase Storage bucket requires Blaze/CORS configuration
    if (TEXT_INLINE_EXTENSIONS.includes(check.extension) && params.file.size <= MAX_INLINE_TEXT_BYTES) {
      const inlineContent = await params.file.text();
      const record: Omit<ManagedFile, 'createdAt' | 'updatedAt'> = {
        id: fileId,
        fileName: sanitizeString(params.file.name, 180),
        extension: check.extension,
        mimeType: sanitizeString(params.file.type || 'text/plain', 120),
        sizeBytes: params.file.size,
        sizeLabel: formatBytes(params.file.size),
        version: sanitizeString(params.version || '1.0.0', 32),
        visibility: params.visibility,
        storageType: 'inline_text',
        inlineContent,
        toolId: sanitizeString(params.toolId || '', 128),
        uploadedBy: uid,
      };
      try {
        await setDoc(doc(db, 'files', fileId), {
          ...record,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          fileRecord: record as ManagedFile,
          usedInlineFallback: true,
          notice:
            'Firebase Storage bucket was unreachable or requires Blaze/CORS setup; saved cleanly as a Firestore-hosted text/code package.',
        };
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.CREATE, `files/${fileId}`);
      }
    }
    throw new Error(
      `Firebase Storage upload could not complete (${storageErr instanceof Error ? storageErr.message : 'bucket unavailable'}). Ensure Firebase Storage is enabled on your Firebase plan and storage.rules are deployed, or attach a verified external download URL.`
    );
  }
}

export async function saveExternalFileRecord(params: {
  id?: string;
  fileName: string;
  extension: ManagedFile['extension'];
  sizeLabel: string;
  version: string;
  visibility: 'PUBLIC' | 'PRIVATE';
  downloadUrl: string;
  toolId?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');
  const id = sanitizeId(params.id || `file-${Date.now()}-${params.fileName.replace(/\.[^.]+$/, '')}`);
  const isNew = !params.id;
  try {
    const payload = {
      id,
      fileName: sanitizeString(params.fileName, 180),
      extension: params.extension,
      mimeType: 'application/octet-stream',
      sizeBytes: 0,
      sizeLabel: sanitizeString(params.sizeLabel || 'External', 32),
      version: sanitizeString(params.version || '1.0.0', 32),
      visibility: params.visibility,
      storageType: 'external_url' as const,
      downloadUrl: sanitizeString(params.downloadUrl, 1000),
      toolId: sanitizeString(params.toolId || '', 128),
      uploadedBy: uid,
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    };
    if (isNew) {
      await setDoc(doc(db, 'files', id), payload);
    } else {
      await updateDoc(doc(db, 'files', id), payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `files/${id}`);
  }
}

export async function updateFileVisibility(
  fileId: string,
  visibility: 'PUBLIC' | 'PRIVATE'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'files', fileId), {
      visibility,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `files/${fileId}`);
  }
}

export async function deleteFileRecord(file: ManagedFile): Promise<void> {
  try {
    if (file.storageType === 'firebase_storage' && file.storagePath) {
      try {
        await deleteObject(ref(storage, file.storagePath));
      } catch {
        // Proceed to delete metadata record if object was already removed
      }
    }
    await deleteDoc(doc(db, 'files', file.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `files/${file.id}`);
  }
}

export function triggerFileDownload(file: ManagedFile): void {
  if (file.visibility !== 'PUBLIC' && !auth.currentUser) {
    throw new Error('This file is private and cannot be downloaded.');
  }
  if (file.storageType === 'inline_text' && typeof file.inlineContent === 'string') {
    const blob = new Blob([file.inlineContent], { type: file.mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  if (file.downloadUrl) {
    const link = document.createElement('a');
    link.href = file.downloadUrl;
    link.download = file.fileName;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }
  throw new Error('No downloadable file URL or content attached.');
}

// -----------------------------------------------------------------------------
// Free Fire Top-Up Shop
// -----------------------------------------------------------------------------
export async function fetchTopupProducts(adminMode = false): Promise<TopupProduct[]> {
  try {
    const q = adminMode
      ? query(collection(db, 'topup_products'), orderBy('sortOrder', 'asc'), limit(100))
      : query(
          collection(db, 'topup_products'),
          where('isEnabled', '==', true),
          limit(100)
        );
    const snap = await getDocsLive(q);
    return snap.docs
      .map((d) => d.data() as TopupProduct)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'topup_products');
  }
}

export async function saveTopupProduct(
  input: Omit<TopupProduct, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(input.id || input.name);
  const path = `topup_products/${id}`;
  try {
    const pricingMode =
      input.pricingMode === 'free' || (input.pricingMode !== 'paid' && Number(input.price) <= 0)
        ? 'free'
        : 'paid';
    const payload: Record<string, unknown> = {
      id,
      name: sanitizeString(input.name, 120),
      productType: input.productType,
      serviceCategoryId: sanitizeString(input.serviceCategoryId || 'diamond', 80),
      diamondAmount: Math.max(0, Number(input.diamondAmount) || 0),
      bonusText: sanitizeString(input.bonusText || '', 120),
      description: sanitizeString(input.description, 1000),
      pricingMode,
      price: pricingMode === 'free' ? 0 : Math.max(0, Number(input.price) || 0),
      ...(input.oldPrice !== undefined ? { oldPrice: Math.max(0, Number(input.oldPrice) || 0) } : {}),
      discountBadge: sanitizeString(input.discountBadge || '', 32),
      buttonText: sanitizeString(input.buttonText || '', 40),
      purchaseLink: sanitizeString(input.purchaseLink || '', 600),
      currency: sanitizeString(input.currency || 'BDT', 12),
      imageUrl: sanitizeString(input.imageUrl || '', 150000),
      isEnabled: Boolean(input.isEnabled),
      inStock: Boolean(input.inStock),
      sortOrder: Number(input.sortOrder) || 0,
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    };
    if (isNew) {
      await setDoc(doc(db, 'topup_products', id), payload);
    } else {
      await updateDoc(doc(db, 'topup_products', id), payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteTopupProduct(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'topup_products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `topup_products/${productId}`);
  }
}

// -----------------------------------------------------------------------------
// Guild Glory Bot Shop (Separate Collection)
// -----------------------------------------------------------------------------
export async function fetchGloryPackages(adminMode = false): Promise<GloryPackage[]> {
  try {
    const q = adminMode
      ? query(collection(db, 'glory_packages'), orderBy('sortOrder', 'asc'), limit(100))
      : query(
          collection(db, 'glory_packages'),
          where('isEnabled', '==', true),
          limit(100)
        );
    const snap = await getDocsLive(q);
    return snap.docs
      .map((d) => d.data() as GloryPackage)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'glory_packages');
  }
}

export async function saveGloryPackage(
  input: Omit<GloryPackage, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(input.id || input.name);
  const path = `glory_packages/${id}`;
  try {
    const pricingMode =
      input.pricingMode === 'free' || (input.pricingMode !== 'paid' && Number(input.price) <= 0)
        ? 'free'
        : 'paid';
    const payload: Record<string, unknown> = {
      id,
      name: sanitizeString(input.name, 120),
      serviceCategoryId: sanitizeString(input.serviceCategoryId || 'glory-bot', 80),
      gloryTarget: sanitizeString(input.gloryTarget, 80),
      estimatedTime: sanitizeString(input.estimatedTime, 80),
      description: sanitizeString(input.description, 1500),
      features: (input.features || []).map((f) => sanitizeString(f, 180)).filter(Boolean).slice(0, 10),
      requirements: sanitizeString(input.requirements || '', 500),
      pricingMode,
      price: pricingMode === 'free' ? 0 : Math.max(0, Number(input.price) || 0),
      ...(input.oldPrice !== undefined ? { oldPrice: Math.max(0, Number(input.oldPrice) || 0) } : {}),
      discountBadge: sanitizeString(input.discountBadge || '', 32),
      buttonText: sanitizeString(input.buttonText || '', 40),
      purchaseLink: sanitizeString(input.purchaseLink || '', 600),
      currency: sanitizeString(input.currency || 'BDT', 12),
      imageUrl: sanitizeString(input.imageUrl || '', 150000),
      isEnabled: Boolean(input.isEnabled),
      inStock: Boolean(input.inStock),
      sortOrder: Number(input.sortOrder) || 0,
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    };
    if (isNew) {
      await setDoc(doc(db, 'glory_packages', id), payload);
    } else {
      await updateDoc(doc(db, 'glory_packages', id), payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteGloryPackage(packageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'glory_packages', packageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `glory_packages/${packageId}`);
  }
}

// -----------------------------------------------------------------------------
// Orders & PII-Isolated Public Order Trackers + Instant Pay SMS Verification
// -----------------------------------------------------------------------------
export async function createOrderAtomic(input: {
  orderType: OrderType;
  productId: string;
  productName: string;
  amount: number;
  currency: string;
  customerName: string;
  gameUidOrGuildId: string;
  guildDetails?: string;
  contactInfo: string;
  paymentMethod: string;
  paymentReference: string;
  customerNotes?: string;
}): Promise<{ orderId: string; orderCode: string; status: OrderStatus; paymentVerified: boolean }> {
  const orderId = sanitizeId(`ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const orderCode = generateOrderCode();
  const notifId = sanitizeId(`notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const cleanAmount = Math.max(0, Math.round((Number(input.amount) || 0) * 100) / 100);
  const isFreeOrder = cleanAmount === 0;
  const cleanPaymentRef = isFreeOrder
    ? sanitizeString(input.paymentReference || 'FREE_CLAIM', 120) || 'FREE_CLAIM'
    : sanitizeString(input.paymentReference, 120);
  const cleanPaymentMethod = isFreeOrder
    ? sanitizeString(input.paymentMethod || 'FREE', 60) || 'FREE'
    : sanitizeString(input.paymentMethod, 60);

  let initialStatus: OrderStatus = 'Pending';
  let paymentVerified = false;
  let verifiedBy: Order['verifiedBy'] = isFreeOrder ? 'free_claim' : undefined;
  let claimHash: string | undefined;
  let matchedClaimRef: DocumentReference | null = null;

  if (!isFreeOrder) {
    const normalizedTrx = normalizeTrxId(cleanPaymentRef);
    if (normalizedTrx.length >= 4) {
      try {
        claimHash = await computePaymentClaimHash(normalizedTrx, cleanAmount);
        const claimRef = doc(db, 'payment_sms_claims', claimHash);
        const claimSnap = await getDocFromServer(claimRef);
        if (claimSnap.exists()) {
          const claimData = claimSnap.data() as PaymentSmsClaim;
          if (
            claimData.status === 'available' &&
            Math.abs(Number(claimData.amount) - cleanAmount) < 0.01
          ) {
            initialStatus = 'Confirmed';
            paymentVerified = true;
            verifiedBy = 'auto_sms';
            matchedClaimRef = claimRef;
          }
        }
      } catch {
        // Claim lookup unavailable/offline; gracefully queue in Pending Verification
      }
    }
  }

  const cleanUid = sanitizeString(input.gameUidOrGuildId, 64) || 'N/A';
  const cleanCustomerName = sanitizeString(input.customerName, 120) || 'Player';
  const rawContact = sanitizeString(input.contactInfo, 160);
  const cleanContactInfo =
    rawContact.length >= 3 ? rawContact : sanitizeString(`UID: ${cleanUid}`, 160);

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const orderPayload: Record<string, unknown> = {
      id: orderId,
      orderCode,
      orderType: input.orderType,
      productId: sanitizeId(input.productId),
      productName: sanitizeString(input.productName, 160),
      amount: cleanAmount,
      currency: sanitizeString(input.currency || 'BDT', 12),
      customerName: cleanCustomerName,
      gameUidOrGuildId: cleanUid,
      guildDetails: sanitizeString(input.guildDetails || '', 400),
      contactInfo: cleanContactInfo,
      paymentMethod: cleanPaymentMethod,
      paymentReference: cleanPaymentRef,
      paymentVerified,
      ...(claimHash ? { paymentClaimHash: claimHash } : {}),
      ...(verifiedBy ? { verifiedBy } : {}),
      customerNotes: sanitizeString(input.customerNotes || '', 500),
      internalNotes: '',
      status: initialStatus,
      createdAt: now,
      updatedAt: now,
    };

    batch.set(doc(db, 'orders', orderId), orderPayload);

    const publicNote = isFreeOrder
      ? 'Free claim submitted. No payment required.'
      : paymentVerified
      ? 'Instant Pay verified automatically via matched SMS TrxID & amount.'
      : 'Payment submitted to Pending Verification Queue. Waiting for live sync or Admin review.';

    batch.set(doc(db, 'order_trackers', orderCode), {
      orderCode,
      orderId,
      orderType: input.orderType,
      productName: sanitizeString(input.productName, 160),
      amount: cleanAmount,
      currency: sanitizeString(input.currency || 'BDT', 12),
      status: initialStatus,
      publicNote,
      createdAt: now,
      updatedAt: now,
    });

    if (matchedClaimRef) {
      batch.update(matchedClaimRef, {
        status: 'claimed',
        claimedOrderCode: orderCode,
        claimedOrderId: orderId,
        updatedAt: now,
      });
    }

    const typeTitle =
      input.orderType === 'FREE_FIRE_TOPUP'
        ? 'Top-Up'
        : input.orderType === 'GUILD_GLORY_BOT'
        ? 'Guild Glory'
        : 'Tool Access';

    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      title: `${paymentVerified ? 'Auto-Verified ' : 'New '}${typeTitle} Order`,
      message: `${orderCode} · ${sanitizeString(input.productName, 90)} (${isFreeOrder ? 'FREE' : `${cleanAmount} ${input.currency}`})`,
      type: 'order',
      isRead: false,
      relatedId: orderId,
      createdAt: now,
    });

    await batch.commit();
    return { orderId, orderCode, status: initialStatus, paymentVerified };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }
}

export async function lookupOrderTracker(orderCode: string): Promise<OrderTracker | null> {
  const cleanCode = orderCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleanCode || cleanCode.length < 6) return null;
  const path = `order_trackers/${cleanCode}`;
  try {
    const snap = await getDocLive(doc(db, 'order_trackers', cleanCode));
    return snap.exists() ? (snap.data() as OrderTracker) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeOrderTracker(
  orderCode: string,
  onUpdate: (tracker: OrderTracker | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const cleanCode = orderCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleanCode || cleanCode.length < 6) {
    onUpdate(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'order_trackers', cleanCode),
    (snap) => {
      onUpdate(snap.exists() ? (snap.data() as OrderTracker) : null);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function fetchOrdersAdmin(): Promise<Order[]> {
  try {
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(150));
    const snap = await getDocsLive(q);
    return snap.docs.map((d) => d.data() as Order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function updateOrderStatusAtomic(params: {
  orderId: string;
  orderCode: string;
  status: OrderStatus;
  internalNotes?: string;
  publicNote?: string;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    const isApprovedState =
      params.status === 'Confirmed' ||
      params.status === 'Processing' ||
      params.status === 'Completed';

    batch.update(doc(db, 'orders', params.orderId), {
      status: params.status,
      paymentVerified: isApprovedState,
      ...(isApprovedState ? { verifiedBy: 'admin' } : {}),
      internalNotes: sanitizeString(params.internalNotes || '', 1000),
      updatedAt: now,
    });

    if (params.orderCode) {
      const trackerRef = doc(db, 'order_trackers', params.orderCode);
      const trackerSnap = await getDoc(trackerRef);
      if (trackerSnap.exists()) {
        batch.update(trackerRef, {
          status: params.status,
          publicNote: sanitizeString(
            params.publicNote || `Status updated to ${params.status}.`,
            300
          ),
          updatedAt: now,
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${params.orderId}`);
  }
}

// -----------------------------------------------------------------------------
// Instant Pay SMS Records & Auto-Verification Sync (Admin Only)
// -----------------------------------------------------------------------------
export async function fetchPaymentSmsRecordsAdmin(): Promise<PaymentSmsRecord[]> {
  try {
    const q = query(
      collection(db, 'payment_sms_records'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const snap = await getDocsLive(q);
    return snap.docs.map((d) => d.data() as PaymentSmsRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payment_sms_records');
  }
}

function providersCompatible(orderMethod: string, smsProvider: PaymentSmsProvider): boolean {
  if (smsProvider === 'Other') return true;
  const normalizedOrder = orderMethod.toLowerCase();
  const normalizedSms = smsProvider.toLowerCase();
  if (normalizedOrder.includes(normalizedSms)) return true;
  // Treat generic manual channel names gracefully if provider label wasn't standard
  return !normalizedOrder.includes('bkash') && !normalizedOrder.includes('nagad') && !normalizedOrder.includes('rocket');
}

export async function autoMatchPendingOrdersWithSms(): Promise<{
  matchedCount: number;
  matchedCodes: string[];
}> {
  if (!auth.currentUser) {
    throw new Error('Admin authentication required to sync pending queue.');
  }

  try {
    const [pendingOrdersSnap, unmatchedSmsSnap] = await Promise.all([
      getDocsFromServer(
        query(
          collection(db, 'orders'),
          where('status', 'in', ['Pending', 'Payment Review']),
          limit(150)
        )
      ),
      getDocsFromServer(
        query(
          collection(db, 'payment_sms_records'),
          where('status', '==', 'unmatched'),
          limit(150)
        )
      ),
    ]);

    const pendingOrders = pendingOrdersSnap.docs
      .map((d) => d.data() as Order)
      .filter((o) => Number(o.amount) > 0 && normalizeTrxId(o.paymentReference).length >= 4);
    const unmatchedSms = unmatchedSmsSnap.docs.map((d) => d.data() as PaymentSmsRecord);

    if (pendingOrders.length === 0 || unmatchedSms.length === 0) {
      return { matchedCount: 0, matchedCodes: [] };
    }

    const usedSmsIds = new Set<string>();
    const matchedCodes: string[] = [];
    const batch = writeBatch(db);
    const now = serverTimestamp();

    for (const order of pendingOrders) {
      const orderTrx = normalizeTrxId(order.paymentReference);
      const orderAmt = Number(order.amount);

      const candidate = unmatchedSms.find(
        (sms) =>
          !usedSmsIds.has(sms.id) &&
          normalizeTrxId(sms.trxId) === orderTrx &&
          Math.abs(Number(sms.amount) - orderAmt) < 0.01 &&
          providersCompatible(order.paymentMethod || '', sms.provider)
      );

      if (!candidate) continue;
      usedSmsIds.add(candidate.id);
      matchedCodes.push(order.orderCode);

      batch.update(doc(db, 'orders', order.id), {
        status: 'Confirmed' as OrderStatus,
        paymentVerified: true,
        verifiedBy: 'auto_sms',
        matchedSmsId: candidate.id,
        paymentClaimHash: candidate.claimHash,
        updatedAt: now,
      });

      const trackerRef = doc(db, 'order_trackers', order.orderCode);
      const trackerSnap = await getDoc(trackerRef);
      if (trackerSnap.exists()) {
        batch.update(trackerRef, {
          status: 'Confirmed' as OrderStatus,
          publicNote: 'Instant Pay verified automatically via matched SMS TrxID & amount.',
          updatedAt: now,
        });
      }

      batch.update(doc(db, 'payment_sms_records', candidate.id), {
        status: 'matched',
        matchedOrderId: order.id,
        matchedOrderCode: order.orderCode,
        updatedAt: now,
      });

      const claimRef = doc(db, 'payment_sms_claims', candidate.claimHash);
      const claimSnap = await getDoc(claimRef);
      if (claimSnap.exists()) {
        batch.update(claimRef, {
          status: 'claimed',
          claimedOrderId: order.id,
          claimedOrderCode: order.orderCode,
          updatedAt: now,
        });
      }
    }

    if (matchedCodes.length > 0) {
      await batch.commit();
    }

    return { matchedCount: matchedCodes.length, matchedCodes };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'payment_sms_records');
  }
}

export async function addPaymentSmsRecordsBatch(
  inputs: Array<{
    provider: PaymentSmsProvider;
    trxId: string;
    amount: number;
    senderNumber?: string;
    rawMessage?: string;
    receivedAt?: string;
  }>
): Promise<{ added: number; skippedDuplicates: number; matchedCount: number; matchedCodes: string[] }> {
  if (!auth.currentUser) {
    throw new Error('Admin authentication required to save SMS records.');
  }

  let added = 0;
  let skippedDuplicates = 0;

  try {
    const existingSnap = await getDocsFromServer(
      query(collection(db, 'payment_sms_records'), limit(200))
    );
    const existingHashes = new Set(
      existingSnap.docs.map((d) => (d.data() as PaymentSmsRecord).claimHash)
    );

    const batch = writeBatch(db);
    const now = serverTimestamp();

    for (const item of inputs) {
      const cleanTrx = normalizeTrxId(item.trxId);
      const cleanAmount = Math.round(Number(item.amount) * 100) / 100;
      if (cleanTrx.length < 4 || !Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        continue;
      }

      const claimHash = await computePaymentClaimHash(cleanTrx, cleanAmount);
      if (existingHashes.has(claimHash)) {
        skippedDuplicates += 1;
        continue;
      }
      existingHashes.add(claimHash);

      const recordId = sanitizeId(`sms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
      const smsPayload: Record<string, unknown> = {
        id: recordId,
        provider: item.provider,
        trxId: sanitizeString(cleanTrx, 40),
        amount: cleanAmount,
        ...(item.senderNumber ? { senderNumber: sanitizeString(item.senderNumber, 32) } : {}),
        ...(item.rawMessage ? { rawMessage: sanitizeString(item.rawMessage, 600) } : {}),
        ...(item.receivedAt ? { receivedAt: sanitizeString(item.receivedAt, 60) } : {}),
        claimHash,
        status: 'unmatched',
        createdAt: now,
        updatedAt: now,
      };

      batch.set(doc(db, 'payment_sms_records', recordId), smsPayload);

      const claimRef = doc(db, 'payment_sms_claims', claimHash);
      const claimSnap = await getDoc(claimRef);
      if (!claimSnap.exists()) {
        batch.set(claimRef, {
          claimHash,
          provider: item.provider,
          amount: cleanAmount,
          status: 'available',
          createdAt: now,
          updatedAt: now,
        });
      }
      added += 1;
    }

    if (added > 0) {
      await batch.commit();
    }

    const syncRes = await autoMatchPendingOrdersWithSms();
    return {
      added,
      skippedDuplicates,
      matchedCount: syncRes.matchedCount,
      matchedCodes: syncRes.matchedCodes,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'payment_sms_records');
  }
}

export async function updatePaymentSmsStatus(
  record: PaymentSmsRecord,
  status: 'unmatched' | 'ignored'
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Admin authentication required.');
  }
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    batch.update(doc(db, 'payment_sms_records', record.id), {
      status,
      updatedAt: now,
    });

    const claimRef = doc(db, 'payment_sms_claims', record.claimHash);
    const claimSnap = await getDoc(claimRef);
    if (status === 'ignored') {
      if (claimSnap.exists() && (claimSnap.data() as PaymentSmsClaim).status !== 'claimed') {
        batch.delete(claimRef);
      }
    } else if (!claimSnap.exists()) {
      batch.set(claimRef, {
        claimHash: record.claimHash,
        provider: record.provider,
        amount: record.amount,
        status: 'available',
        createdAt: now,
        updatedAt: now,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payment_sms_records/${record.id}`);
  }
}

export async function deletePaymentSmsRecord(record: PaymentSmsRecord): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Admin authentication required.');
  }
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'payment_sms_records', record.id));

    const claimRef = doc(db, 'payment_sms_claims', record.claimHash);
    const claimSnap = await getDoc(claimRef);
    if (claimSnap.exists() && (claimSnap.data() as PaymentSmsClaim).status !== 'claimed') {
      batch.delete(claimRef);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `payment_sms_records/${record.id}`);
  }
}

// -----------------------------------------------------------------------------
// Website Content & Payment Settings
// -----------------------------------------------------------------------------
function normalizeBannerSettings(raw?: Partial<WebsitePublicSettings['bannerSettings']>) {
  const merged = {
    ...DEFAULT_BANNER_SETTINGS,
    ...(raw || {}),
  };
  if (!raw?.bannerSettingsVersion && raw?.objectFit === 'cover') {
    merged.objectFit = 'smart';
  }
  return merged;
}

export async function fetchPublicSettings(): Promise<WebsitePublicSettings> {
  try {
    const snap = await getDocLive(doc(db, 'website_settings', 'public'));
    if (!snap.exists()) return DEFAULT_PUBLIC_SETTINGS;
    const raw = snap.data() as WebsitePublicSettings;
    const merged: WebsitePublicSettings = {
      ...DEFAULT_PUBLIC_SETTINGS,
      ...raw,
      bannerSettings: normalizeBannerSettings(raw.bannerSettings),
      backgroundMusic: {
        ...DEFAULT_BACKGROUND_MUSIC,
        ...(raw.backgroundMusic || {}),
      },
    };
    if (!merged.siteName || merged.siteName.trim().toUpperCase() === 'LALA DIGITAL') {
      merged.siteName = 'FF LALA HUB';
    }
    return merged;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'website_settings/public');
  }
}

export async function fetchPaymentSettings(): Promise<PaymentSettings> {
  try {
    const snap = await getDocLive(doc(db, 'website_settings', 'payments'));
    return normalizePaymentSettings(snap.exists() ? (snap.data() as PaymentSettings) : null);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'website_settings/payments');
  }
}

export async function uploadSiteLogo(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ url: string; storagePath: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required before uploading a site logo.');

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const allowedExts = ['png', 'svg', 'webp'];
  const allowedMimes = ['image/png', 'image/svg+xml', 'image/webp'];
  if (!allowedExts.includes(ext) && !allowedMimes.includes(file.type.toLowerCase())) {
    throw new Error('Only PNG, SVG, and WebP logo files are supported.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Logo file size must be 5 MB or less.');
  }

  const contentType =
    file.type ||
    (ext === 'svg' ? 'image/svg+xml' : ext === 'webp' ? 'image/webp' : 'image/png');
  const safeExt = allowedExts.includes(ext) ? ext : 'png';
  const storagePath = `thumbnails/brand/site-logo-${Date.now()}.${safeExt}`;
  const storageRef = ref(storage, storagePath);

  const url = await new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, { contentType });
    const timeoutId = window.setTimeout(() => {
      task.cancel();
      reject(new Error('Upload timed out. Check Firebase Storage configuration.'));
    }, 15000);

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && onProgress) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (err) => {
        window.clearTimeout(timeoutId);
        reject(err);
      },
      async () => {
        window.clearTimeout(timeoutId);
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          resolve(downloadUrl);
        } catch (urlErr) {
          reject(urlErr);
        }
      }
    );
  });

  return { url, storagePath };
}

export async function deleteSiteLogoFromStorage(storagePath?: string): Promise<void> {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    // Ignore if already deleted from Storage
  }
}

export async function saveWebsitePublicSettings(
  settings: Omit<WebsitePublicSettings, 'id' | 'updatedAt'>
): Promise<void> {
  try {
    const payload = {
      ...settings,
      id: 'public' as const,
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'website_settings', 'public'), payload);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('lala-settings-updated', {
          detail: { ...settings, id: 'public' },
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'website_settings/public');
  }
}

export async function savePaymentSettings(
  settings: Omit<PaymentSettings, 'id' | 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'website_settings', 'payments'), {
      ...settings,
      id: 'payments',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'website_settings/payments');
  }
}

// -----------------------------------------------------------------------------
// Contact Messages & Notifications
// -----------------------------------------------------------------------------
export async function submitContactMessage(input: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<void> {
  const id = sanitizeId(`msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const notifId = sanitizeId(`notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    batch.set(doc(db, 'contact_messages', id), {
      id,
      name: sanitizeString(input.name, 120),
      email: sanitizeString(input.email, 200),
      subject: sanitizeString(input.subject, 180),
      message: sanitizeString(input.message, 3000),
      status: 'unread',
      createdAt: now,
    });

    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      title: 'New Contact Inquiry',
      message: `${sanitizeString(input.name, 60)}: ${sanitizeString(input.subject, 100)}`,
      type: 'contact',
      isRead: false,
      relatedId: id,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `contact_messages/${id}`);
  }
}

export async function fetchContactMessagesAdmin(): Promise<ContactMessage[]> {
  try {
    const q = query(collection(db, 'contact_messages'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocsLive(q);
    return snap.docs.map((d) => d.data() as ContactMessage);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'contact_messages');
  }
}

export async function updateContactMessageStatus(
  messageId: string,
  status: ContactMessage['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'contact_messages', messageId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `contact_messages/${messageId}`);
  }
}

export async function deleteContactMessage(messageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'contact_messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `contact_messages/${messageId}`);
  }
}

export async function fetchNotificationsAdmin(): Promise<AdminNotification[]> {
  try {
    const q = query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocsLive(q);
    return snap.docs.map((d) => d.data() as AdminNotification);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

// -----------------------------------------------------------------------------
// Admin Access Management
// -----------------------------------------------------------------------------
export async function fetchAdmins(): Promise<AdminUser[]> {
  try {
    const q = query(collection(db, 'admins'), limit(50));
    const snap = await getDocsLive(q);
    return snap.docs.map((d) => d.data() as AdminUser);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function addAdminUser(input: Omit<AdminUser, 'createdAt'>): Promise<void> {
  const uid = sanitizeId(input.uid);
  try {
    await setDoc(doc(db, 'admins', uid), {
      uid,
      email: sanitizeString(input.email, 200),
      displayName: sanitizeString(input.displayName, 120),
      role: input.role,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${uid}`);
  }
}

export async function removeAdminUser(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
  }
}

// -----------------------------------------------------------------------------
// Banners & Service Categories
// -----------------------------------------------------------------------------
export async function fetchBannersAdmin(): Promise<BannerSlideItem[]> {
  try {
    const snap = await getDocsLive(query(collection(db, 'banners'), orderBy('sortOrder', 'asc'), limit(60)));
    return snap.docs.map((d) => d.data() as BannerSlideItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'banners');
  }
}

export async function fetchServiceCategoriesAdmin(): Promise<ServiceCategoryCard[]> {
  try {
    const snap = await getDocsLive(
      query(collection(db, 'service_categories'), orderBy('sortOrder', 'asc'), limit(40))
    );
    return snap.docs.map((d) => d.data() as ServiceCategoryCard);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'service_categories');
  }
}

export async function fetchFullAdminSnapshotFromFirestore(): Promise<CmsStateSnapshot> {
  const [
    settings,
    paymentSettings,
    banners,
    categories,
    tools,
    files,
    serviceCategories,
    topupProducts,
    gloryPackages,
    orders,
    paymentSmsRecords,
    messages,
    notifications,
  ] = await Promise.all([
    fetchPublicSettings(),
    fetchPaymentSettings(),
    fetchBannersAdmin(),
    fetchCategories(),
    fetchAllToolsAdmin(),
    fetchAllFilesAdmin(),
    fetchServiceCategoriesAdmin(),
    fetchTopupProducts(true),
    fetchGloryPackages(true),
    fetchOrdersAdmin(),
    fetchPaymentSmsRecordsAdmin(),
    fetchContactMessagesAdmin(),
    fetchNotificationsAdmin(),
  ]);

  return {
    settings,
    paymentSettings,
    banners,
    categories,
    tools,
    files,
    serviceCategories,
    topupProducts,
    gloryPackages,
    orders,
    paymentSmsRecords,
    messages,
    notifications,
    activityLog: [],
  };
}

export async function fetchPublicSnapshotFromFirestore(): Promise<CmsStateSnapshot> {
  const [
    settingsSnap,
    paymentsSnap,
    bannersSnap,
    categoriesSnap,
    toolsSnap,
    filesSnap,
    serviceCatsSnap,
    topupsSnap,
    glorySnap,
  ] = await Promise.all([
    getDocFromServer(doc(db, 'website_settings', 'public')),
    getDocFromServer(doc(db, 'website_settings', 'payments')),
    getDocsFromServer(query(collection(db, 'banners'), where('active', '==', true), limit(50))),
    getDocsFromServer(query(collection(db, 'categories'), limit(50))),
    getDocsFromServer(
      query(
        collection(db, 'tools'),
        where('status', '==', 'PUBLIC'),
        where('isPublished', '==', true),
        limit(60)
      )
    ),
    getDocsFromServer(query(collection(db, 'files'), where('visibility', '==', 'PUBLIC'), limit(100))),
    getDocsFromServer(query(collection(db, 'service_categories'), where('isPublished', '==', true), limit(40))),
    getDocsFromServer(query(collection(db, 'topup_products'), where('isEnabled', '==', true), limit(100))),
    getDocsFromServer(query(collection(db, 'glory_packages'), where('isEnabled', '==', true), limit(100))),
  ]);

  const rawSettings = settingsSnap.exists()
    ? (settingsSnap.data() as WebsitePublicSettings)
    : null;
  const settings: WebsitePublicSettings = {
    ...DEFAULT_PUBLIC_SETTINGS,
    ...(rawSettings || {}),
    bannerSettings: normalizeBannerSettings(rawSettings?.bannerSettings),
    announcementBar: {
      ...DEFAULT_PUBLIC_SETTINGS.announcementBar!,
      ...(rawSettings?.announcementBar || {}),
    },
    maintenanceMode: {
      ...DEFAULT_PUBLIC_SETTINGS.maintenanceMode!,
      ...(rawSettings?.maintenanceMode || {}),
    },
    backgroundMusic: {
      ...DEFAULT_BACKGROUND_MUSIC,
      ...(rawSettings?.backgroundMusic || {}),
    },
  };
  const paymentSettings: PaymentSettings = normalizePaymentSettings(
    paymentsSnap.exists() ? (paymentsSnap.data() as PaymentSettings) : null
  );

  return {
    settings,
    paymentSettings,
    banners: bannersSnap.docs
      .map((d) => d.data() as BannerSlideItem)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    categories: categoriesSnap.docs
      .map((d) => d.data() as Category)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    tools: toolsSnap.docs
      .map((d) => d.data() as Tool)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    files: filesSnap.docs.map((d) => d.data() as ManagedFile),
    serviceCategories: serviceCatsSnap.docs
      .map((d) => d.data() as ServiceCategoryCard)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    topupProducts: topupsSnap.docs
      .map((d) => d.data() as TopupProduct)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    gloryPackages: glorySnap.docs
      .map((d) => d.data() as GloryPackage)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    orders: [],
    orderTrackers: {},
    messages: [],
    notifications: [],
    activityLog: [],
  };
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function assertInlineImageUnderCap(value: string | undefined, label: string): string {
  const clean = (value || '').trim();
  if (!clean) return '';
  if (clean.startsWith('data:image/') && clean.length > 150000) {
    throw new Error(
      `${label} ছবির সাইজ ১৫০ KB-এর বেশি হয়েছে। অনুগ্রহ করে ছোট ছবি আপলোড করুন অথবা image URL দিন।`
    );
  }
  return sanitizeString(clean, 150000);
}

function normalizeBackgroundMusicForRule(
  raw?: WebsitePublicSettings['backgroundMusic']
) {
  const src = raw || DEFAULT_BACKGROUND_MUSIC;
  return {
    enabled: Boolean(src.enabled),
    audioUrl: sanitizeString(String(src.audioUrl || ''), 1500),
    fileName: sanitizeString(String(src.fileName || ''), 200),
    volume: Number.isFinite(Number(src.volume))
      ? Math.max(0, Math.min(100, Math.round(Number(src.volume))))
      : 45,
  };
}

async function syncCollectionToFirestore<T extends { id: string }>(
  collectionName: string,
  items: T[],
  mapPayload: (item: T, existingData?: Record<string, unknown>) => Record<string, unknown>
): Promise<void> {
  try {
    const existingSnap = await getDocsFromServer(collection(db, collectionName));
    const existingDocs = new Map<string, Record<string, unknown>>();
    existingSnap.forEach((d) => {
      existingDocs.set(d.id, d.data() as Record<string, unknown>);
    });

    const targetIds = new Set<string>();
    const ops: Array<{ type: 'set'; id: string; data: Record<string, unknown> } | { type: 'delete'; id: string }> = [];

    for (const item of items) {
      const id = sanitizeId(item.id);
      if (!id) continue;
      targetIds.add(id);
      const prevDoc = existingDocs.get(id);
      const payload = stripUndefined({
        ...mapPayload(item, prevDoc),
        id,
        createdAt: prevDoc?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      ops.push({ type: 'set', id, data: payload });
    }

    for (const existingId of existingDocs.keys()) {
      if (!targetIds.has(existingId)) {
        ops.push({ type: 'delete', id: existingId });
      }
    }

    for (let i = 0; i < ops.length; i += 380) {
      const chunk = ops.slice(i, i + 380);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const docRef = doc(db, collectionName, op.id);
        if (op.type === 'set') {
          batch.set(docRef, op.data);
        } else {
          batch.delete(docRef);
        }
      }
      await batch.commit();
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('ছবির সাইজ')) {
      throw error;
    }
    if (error instanceof Error && error.message.includes('ব্যানারে')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, collectionName);
  }
}

export async function saveCmsSnapshotToFirestore(
  patch: Partial<CmsStateSnapshot>,
  fallbackSnapshot?: CmsStateSnapshot
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Firebase-এ সেভ করতে প্রথমে Google Admin দিয়ে সাইন-ইন করুন।');
  }
  if (!auth.currentUser.emailVerified) {
    throw new Error('আপনার Google অ্যাকাউন্টের email verified নয়। অনুমোদিত Admin অ্যাকাউন্ট ব্যবহার করুন।');
  }

  const now = serverTimestamp();
  const publicSettingsRef = doc(db, 'website_settings', 'public');
  const existingPublicSnap = await getDocLive(publicSettingsRef).catch(() => null);
  const existingPublicData = existingPublicSnap?.exists()
    ? (existingPublicSnap.data() as Partial<WebsitePublicSettings>)
    : null;
  const wasInitialized = Boolean(existingPublicData?.catalogInitialized);

  if (patch.settings) {
    const mergedMusic = normalizeBackgroundMusicForRule(
      patch.settings.backgroundMusic || existingPublicData?.backgroundMusic
    );
    const mergedBannerSettings = {
      ...DEFAULT_BANNER_SETTINGS,
      ...(existingPublicData?.bannerSettings || {}),
      ...(patch.settings.bannerSettings || {}),
    };
    const cleanSettings = stripUndefined({
      ...DEFAULT_PUBLIC_SETTINGS,
      ...(existingPublicData || {}),
      ...patch.settings,
      siteLogoUrl: assertInlineImageUnderCap(patch.settings.siteLogoUrl, 'Site Logo'),
      faviconUrl: assertInlineImageUnderCap(patch.settings.faviconUrl, 'Site Favicon'),
      bannerSettings: mergedBannerSettings,
      backgroundMusic: mergedMusic,
      id: 'public',
      catalogInitialized: true,
      updatedAt: now,
    });
    try {
      await setDoc(publicSettingsRef, cleanSettings);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'website_settings/public');
    }
  } else if (!wasInitialized) {
    const mergedMusic = normalizeBackgroundMusicForRule(
      fallbackSnapshot?.settings?.backgroundMusic || existingPublicData?.backgroundMusic
    );
    const cleanSettings = stripUndefined({
      ...DEFAULT_PUBLIC_SETTINGS,
      ...(fallbackSnapshot?.settings || {}),
      ...(existingPublicData || {}),
      backgroundMusic: mergedMusic,
      id: 'public',
      catalogInitialized: true,
      updatedAt: now,
    });
    try {
      await setDoc(publicSettingsRef, cleanSettings);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'website_settings/public');
    }
  }

  if (patch.paymentSettings) {
    try {
      await setDoc(
        doc(db, 'website_settings', 'payments'),
        stripUndefined({
          ...normalizePaymentSettings(patch.paymentSettings),
          id: 'payments',
          updatedAt: now,
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'website_settings/payments');
    }
  }

  const mapBanner = (b: BannerSlideItem) => {
    const cleanImage = assertInlineImageUnderCap(b.image, `ব্যানার "${b.title || b.id}"`);
    const cleanVideoUrl = sanitizeString(b.videoUrl || '', 2000);
    if (!cleanImage && !cleanVideoUrl) {
      throw new Error(
        `ব্যানারে (${b.title || b.id}) অবশ্যই একটি ছবি অথবা ভিডিও লিঙ্ক থাকতে হবে।`
      );
    }
    const clampedBrightness = Number.isFinite(Number(b.brightness))
      ? Math.max(20, Math.min(200, Math.round(Number(b.brightness))))
      : 100;
    const hasOverlay =
      b.overlayOpacity !== undefined && Number.isFinite(Number(b.overlayOpacity));
    const validFitMode =
      b.fitMode && ['smart', 'cover', 'contain', 'fill'].includes(b.fitMode)
        ? b.fitMode
        : undefined;
    return {
      mediaType: b.mediaType === 'video' ? 'video' : 'image',
      image: cleanImage,
      videoUrl: cleanVideoUrl,
      title: sanitizeString(b.title || '', 120),
      subtitle: sanitizeString(b.subtitle || '', 240),
      buttonText: sanitizeString(b.buttonText || '', 40),
      link: sanitizeString(b.link || '', 600),
      brightness: clampedBrightness,
      ...(hasOverlay
        ? { overlayOpacity: Math.max(0, Math.min(100, Math.round(Number(b.overlayOpacity)))) }
        : {}),
      ...(validFitMode ? { fitMode: validFitMode } : {}),
      page: b.page || 'both',
      active: Boolean(b.active),
      sortOrder: Number(b.sortOrder) || 0,
    };
  };

  const mapCategory = (c: Category) => ({
    name: sanitizeString(c.name || 'Category', 60) || 'Category',
    slug: slugify(c.slug || c.name || c.id).slice(0, 80).replace(/-+$/, '') || 'category',
    description: sanitizeString(c.description || '', 300),
    sortOrder: Number(c.sortOrder) || 0,
  });

  const mapTool = (t: Tool) => ({
    name: sanitizeString(t.name || 'Untitled', 120) || 'Untitled',
    slug: slugify(t.slug || t.name || t.id) || sanitizeId(t.id),
    shortDescription: sanitizeString(t.shortDescription || '', 260),
    description: sanitizeString(t.description || '', 8000),
    features: (t.features || []).map((f) => sanitizeString(f, 200)).filter(Boolean).slice(0, 15),
    installInstructions: sanitizeString(t.installInstructions || '', 4000),
    categoryId: t.categoryId ? sanitizeId(t.categoryId) : '',
    categoryName: sanitizeString(t.categoryName || '', 60),
    version: sanitizeString(t.version || '', 32),
    releaseDate: sanitizeString(t.releaseDate || '', 32),
    fileSize: sanitizeString(t.fileSize || '', 32),
    fileFormat: sanitizeString(t.fileFormat || '', 24),
    thumbnailUrl: assertInlineImageUnderCap(t.thumbnailUrl, `কার্ড "${t.name}"`),
    screenshots: (t.screenshots || []).map((s) => sanitizeString(s, 600)).filter(Boolean).slice(0, 8),
    downloadFileId: sanitizeString(t.downloadFileId || '', 128),
    downloadUrl: sanitizeString(t.downloadUrl || '', 1000),
    downloadLink: sanitizeString(t.downloadLink || '', 1000),
    videoLink: sanitizeString(t.videoLink || '', 1000),
    sourceCodeUrl: sanitizeString(t.sourceCodeUrl || '', 600),
    badgeText: sanitizeString(t.badgeText || '', 40),
    buttonText: sanitizeString(t.buttonText || '', 40),
    detailsLink: sanitizeString(t.detailsLink || '', 600),
    pricingMode: t.pricingMode === 'paid' ? 'paid' : 'free',
    price: t.pricingMode === 'paid' ? Math.max(0, Number(t.price) || 0) : 0,
    currency: sanitizeString(t.currency || 'BDT', 12) || 'BDT',
    sortOrder: Number(t.sortOrder) || 0,
    inStock: t.inStock !== false,
    status: t.status || 'PUBLIC',
    isPublished: Boolean(t.isPublished),
    downloadCount: Math.max(0, Number(t.downloadCount) || 0),
  });

  const mapManagedFile = (f: ManagedFile, existing?: Record<string, unknown>) => ({
    fileName: sanitizeString(f.fileName || 'file', 180) || 'file',
    extension: f.extension,
    mimeType: sanitizeString(f.mimeType || 'application/octet-stream', 120),
    sizeBytes: Math.max(0, Number(f.sizeBytes) || 0),
    sizeLabel: sanitizeString(f.sizeLabel || 'File', 32),
    version: sanitizeString(f.version || '1.0.0', 32),
    visibility: f.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC',
    storageType: f.storageType || 'external_url',
    ...(f.storagePath ? { storagePath: sanitizeString(f.storagePath, 400) } : {}),
    ...(f.downloadUrl ? { downloadUrl: sanitizeString(f.downloadUrl, 1000) } : {}),
    ...(typeof f.inlineContent === 'string'
      ? { inlineContent: sanitizeString(f.inlineContent, 150000) }
      : {}),
    ...(f.toolId ? { toolId: sanitizeString(f.toolId, 128) } : {}),
    uploadedBy:
      (typeof existing?.uploadedBy === 'string' && existing.uploadedBy) ||
      f.uploadedBy ||
      auth.currentUser?.uid ||
      'admin',
  });

  const mapServiceCategory = (s: ServiceCategoryCard) => ({
    slug: slugify(s.slug || s.title || s.id).slice(0, 80).replace(/-+$/, '') || 'service',
    title: sanitizeString(s.title || 'Service', 120) || 'Service',
    subtitle: sanitizeString(s.subtitle || '', 300),
    categoryLabel: sanitizeString(s.categoryLabel || 'Service', 60) || 'Service',
    fromPriceText: sanitizeString(s.fromPriceText || '', 40),
    badgeText: sanitizeString(s.badgeText || '', 40),
    imageUrl: assertInlineImageUnderCap(s.imageUrl, `সার্ভিস কার্ড "${s.title}"`),
    buttonText: sanitizeString(s.buttonText || '', 40),
    detailsLink: sanitizeString(s.detailsLink || '', 600),
    kind: s.kind || 'custom',
    accent: s.accent === 'blue' ? 'blue' : 'green',
    sortOrder: Number(s.sortOrder) || 0,
    isPublished: Boolean(s.isPublished),
    inStock: s.inStock !== false,
  });

  const mapTopupProduct = (p: TopupProduct) => {
    const pricingMode =
      p.pricingMode === 'free' || (p.pricingMode !== 'paid' && Number(p.price) <= 0)
        ? 'free'
        : 'paid';
    return {
      name: sanitizeString(p.name || 'Package', 120) || 'Package',
      productType: p.productType || 'DIAMOND_TOPUP',
      serviceCategoryId: sanitizeString(p.serviceCategoryId || 'diamond', 80),
      diamondAmount: Math.max(0, Number(p.diamondAmount) || 0),
      bonusText: sanitizeString(p.bonusText || '', 120),
      description:
        sanitizeString((p.description || '').trim() || p.name || '-', 1000) || '-',
      pricingMode,
      price: pricingMode === 'free' ? 0 : Math.max(0, Number(p.price) || 0),
      ...(p.oldPrice !== undefined ? { oldPrice: Math.max(0, Number(p.oldPrice) || 0) } : {}),
      discountBadge: sanitizeString(p.discountBadge || '', 32),
      buttonText: sanitizeString(p.buttonText || '', 40),
      purchaseLink: sanitizeString(p.purchaseLink || '', 600),
      currency: sanitizeString(p.currency || 'BDT', 12) || 'BDT',
      imageUrl: assertInlineImageUnderCap(p.imageUrl, `প্যাকেজ "${p.name}"`),
      isEnabled: Boolean(p.isEnabled),
      inStock: Boolean(p.inStock),
      sortOrder: Number(p.sortOrder) || 0,
    };
  };

  const mapGloryPackage = (g: GloryPackage) => {
    const pricingMode =
      g.pricingMode === 'free' || (g.pricingMode !== 'paid' && Number(g.price) <= 0)
        ? 'free'
        : 'paid';
    return {
      name: sanitizeString(g.name || 'Package', 120) || 'Package',
      serviceCategoryId: sanitizeString(g.serviceCategoryId || 'glory-bot', 80),
      gloryTarget: sanitizeString(g.gloryTarget || '+10,000', 80) || '+10,000',
      estimatedTime: sanitizeString(g.estimatedTime || '12-24 Hours', 80) || '12-24 Hours',
      description:
        sanitizeString((g.description || '').trim() || g.name || '-', 1500) || '-',
      features: (g.features || []).map((f) => sanitizeString(f, 180)).filter(Boolean).slice(0, 10),
      requirements: sanitizeString(g.requirements || '', 500),
      pricingMode,
      price: pricingMode === 'free' ? 0 : Math.max(0, Number(g.price) || 0),
      ...(g.oldPrice !== undefined ? { oldPrice: Math.max(0, Number(g.oldPrice) || 0) } : {}),
      discountBadge: sanitizeString(g.discountBadge || '', 32),
      buttonText: sanitizeString(g.buttonText || '', 40),
      purchaseLink: sanitizeString(g.purchaseLink || '', 600),
      currency: sanitizeString(g.currency || 'BDT', 12) || 'BDT',
      imageUrl: assertInlineImageUnderCap(g.imageUrl, `প্যাকেজ "${g.name}"`),
      isEnabled: Boolean(g.isEnabled),
      inStock: Boolean(g.inStock),
      sortOrder: Number(g.sortOrder) || 0,
    };
  };

  if (Array.isArray(patch.banners)) {
    await syncCollectionToFirestore('banners', patch.banners, mapBanner);
  }

  if (Array.isArray(patch.categories)) {
    await syncCollectionToFirestore('categories', patch.categories, mapCategory);
  }

  if (Array.isArray(patch.tools)) {
    await syncCollectionToFirestore('tools', patch.tools, mapTool);
  }

  if (Array.isArray(patch.files)) {
    await syncCollectionToFirestore('files', patch.files, mapManagedFile);
  }

  if (Array.isArray(patch.serviceCategories)) {
    await syncCollectionToFirestore(
      'service_categories',
      patch.serviceCategories,
      mapServiceCategory
    );
  }

  if (Array.isArray(patch.topupProducts)) {
    await syncCollectionToFirestore('topup_products', patch.topupProducts, mapTopupProduct);
  }

  if (Array.isArray(patch.gloryPackages)) {
    await syncCollectionToFirestore('glory_packages', patch.gloryPackages, mapGloryPackage);
  }
}

export async function fetchSecurePaySecretConfig(): Promise<SecurePaySecretConfig | null> {
  const path = 'website_settings/securepay_secret';
  try {
    const snap = await getDocLive(doc(db, 'website_settings', 'securepay_secret'));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<SecurePaySecretConfig>;
    return {
      id: 'securepay_secret',
      apiKey: typeof data.apiKey === 'string' ? data.apiKey : '',
      baseUrl:
        typeof data.baseUrl === 'string' &&
        data.baseUrl.trim() &&
        data.baseUrl.trim().replace(/\/+$/, '') !== 'https://securepaybd.xyz'
          ? data.baseUrl.trim().replace(/\/+$/, '')
          : DEFAULT_SECUREPAY_PUBLIC.baseUrl,
      apiMode:
        data.apiMode === 'checkout_v2'
          ? 'checkout_v2'
          : data.apiMode === 'v1'
          ? 'official'
          : 'official',
      enabled: Boolean(data.enabled),
      updatedAt: data.updatedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

export async function saveSecurePayConfigToFirestore(params: {
  apiKey: string;
  baseUrl: string;
  apiMode: SecurePayApiMode;
  enabled: boolean;
  instructions: string;
  paymentSettings: PaymentSettings;
}): Promise<SecurePayPublicConfig> {
  const cleanKey = params.apiKey.trim();
  const cleanBaseUrl =
    sanitizeString(params.baseUrl.trim().replace(/\/+$/, ''), 300) ||
    DEFAULT_SECUREPAY_PUBLIC.baseUrl;
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?(\/.*)?$/i.test(cleanBaseUrl)) {
    throw new Error('SecurePay BD Base URL অবশ্যই https:// দিয়ে শুরু হতে হবে।');
  }
  const apiMode: SecurePayApiMode =
    params.apiMode === 'checkout_v2'
      ? 'checkout_v2'
      : params.apiMode === 'v1'
      ? 'v1'
      : 'official';
  const configured = cleanKey.length > 0;
  const effectiveEnabled = configured && Boolean(params.enabled);
  const now = serverTimestamp();

  // Store the raw API key ONLY in the Admin-protected document (never publicly readable)
  try {
    await setDoc(doc(db, 'website_settings', 'securepay_secret'), {
      id: 'securepay_secret',
      apiKey: cleanKey,
      baseUrl: cleanBaseUrl,
      apiMode,
      enabled: effectiveEnabled,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'website_settings/securepay_secret');
  }

  // Store ONLY non-secret public metadata in website_settings/payments
  const publicSecurePay = normalizeSecurePayPublic({
    enabled: effectiveEnabled,
    configured,
    baseUrl: cleanBaseUrl,
    apiMode,
    brandName: 'FF LALA HUB',
    domain: 'fflala.top',
    currency: params.paymentSettings.currency || 'BDT',
    instructions:
      sanitizeString(params.instructions.trim(), 500) ||
      DEFAULT_SECUREPAY_PUBLIC.instructions,
    updatedAt: new Date().toISOString(),
  });

  const normalizedPayments = normalizePaymentSettings({
    ...params.paymentSettings,
    securePay: publicSecurePay,
  });

  try {
    await setDoc(
      doc(db, 'website_settings', 'payments'),
      stripUndefined({
        ...normalizedPayments,
        id: 'payments',
        updatedAt: now,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'website_settings/payments');
  }

  return publicSecurePay;
}

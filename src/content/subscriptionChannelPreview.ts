import {
  ChannelPreviewTab,
  ChannelTabPreviewResult,
  fetchChannelTabPreview,
} from './subscriptionsFetcher';
import {
  getCachedDescriptionTranslation,
  shouldTranslateToJapanese,
  translateDescriptionToJapanese,
} from './descriptionTranslator';

/** プレビュー表示対象のチャンネル情報 */
export interface PreviewChannelTarget {
  channelKey: string;
  displayName: string;
  href: string;
  avatarUrl?: string;
}

const TAB_LABELS: ReadonlyArray<{ id: ChannelPreviewTab; label: string }> = [
  { id: 'videos', label: '動画' },
  { id: 'shorts', label: 'ショート' },
  { id: 'streams', label: 'ライブ配信' },
];

const CLOSE_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M18 6 6 18"/>
    <path d="m6 6 12 12"/>
  </svg>
`;

/**
 * フォルダ管理画面の右側に表示するチャンネル詳細プレビューメニューを制御する
 */
export class SubscriptionChannelPreviewController {
  private selected: PreviewChannelTarget | null = null;
  private activeTab: ChannelPreviewTab = 'videos';
  private loading = false;
  private data: ChannelTabPreviewResult | null = null;
  private requestId = 0;

  private translatedDescription: string | null = null;
  private isDescriptionTranslated = false;
  private translatingDescription = false;
  private showOriginalDescription = false;
  private translationRequestId = 0;

  private panelEl: HTMLElement | null = null;
  private workspaceEl: HTMLElement | null = null;
  private pageEl: HTMLElement | null = null;
  private onCloseCallback: (() => void) | null = null;

  /**
   * 閉じる時の外部コールバックを設定する
   */
  public setOnClose(cb: () => void): void {
    this.onCloseCallback = cb;
  }

  /**
   * 現在選択中のチャンネルキーを返す
   */
  public getSelectedChannelKey(): string | null {
    return this.selected?.channelKey ?? null;
  }

  /**
   * ワークスペース要素に右側プレビューパネルを配置する
   */
  public mount(workspaceEl: HTMLElement, pageEl: HTMLElement): void {
    this.workspaceEl = workspaceEl;
    this.pageEl = pageEl;

    if (!this.panelEl) {
      this.panelEl = document.createElement('aside');
      this.panelEl.className = 'ytc-sf-preview-panel';
      this.panelEl.setAttribute('aria-label', 'チャンネル詳細プレビュー');
    }

    if (this.panelEl.parentElement !== workspaceEl) {
      workspaceEl.appendChild(this.panelEl);
    }

    this.syncVisibilityClasses();
    if (this.selected) {
      this.render();
    }
  }

  /**
   * 指定チャンネルのプレビューメニューを開いてデータを読み込む
   */
  public open(target: PreviewChannelTarget): void {
    const isSameChannel = this.selected?.channelKey === target.channelKey;
    this.selected = target;
    if (!isSameChannel) {
      this.activeTab = 'videos';
      this.data = null;
      this.resetDescriptionTranslation();
    }

    this.syncVisibilityClasses();
    if (isSameChannel && this.data && !this.loading) {
      this.render();
      return;
    }
    void this.loadActiveTab();
  }

  /**
   * プレビューメニューを閉じる
   */
  public close(): void {
    this.requestId++;
    this.selected = null;
    this.data = null;
    this.loading = false;
    this.resetDescriptionTranslation();
    this.syncVisibilityClasses();
    this.onCloseCallback?.();
  }

  /**
   * 説明欄の翻訳状態を初期化する
   */
  private resetDescriptionTranslation(): void {
    this.translationRequestId++;
    this.translatedDescription = null;
    this.isDescriptionTranslated = false;
    this.translatingDescription = false;
    this.showOriginalDescription = false;
  }

  /**
   * 説明欄が外国語の場合に日本語へ自動翻訳して状態を反映する
   */
  private resolveDescriptionTranslation(description: string): void {
    const trimmed = description.trim();
    if (!trimmed) {
      this.resetDescriptionTranslation();
      return;
    }

    const cached = getCachedDescriptionTranslation(trimmed);
    if (cached) {
      this.translationRequestId++;
      this.translatingDescription = false;
      this.isDescriptionTranslated = cached.isTranslated;
      this.translatedDescription = cached.isTranslated ? cached.translatedText : null;
      return;
    }

    if (!shouldTranslateToJapanese(trimmed)) {
      this.resetDescriptionTranslation();
      return;
    }

    const tReqId = ++this.translationRequestId;
    this.translatingDescription = true;
    this.isDescriptionTranslated = false;
    this.translatedDescription = null;

    void translateDescriptionToJapanese(description).then((res) => {
      if (tReqId !== this.translationRequestId || this.data?.description !== description) {
        return;
      }
      this.translatingDescription = false;
      this.isDescriptionTranslated = res.isTranslated;
      this.translatedDescription = res.isTranslated ? res.translatedText : null;
      this.render();
    });
  }

  /**
   * ワークスペースとページ要素のクラス状態を同期する
   */
  private syncVisibilityClasses(): void {
    const isOpen = this.selected !== null;
    this.workspaceEl?.classList.toggle('has-preview', isOpen);
    this.pageEl?.classList.toggle('has-channel-preview', isOpen);
    if (this.panelEl) {
      this.panelEl.hidden = !isOpen;
    }
  }

  /**
   * 現在選択中チャンネル・タブのデータを非同期で取得して描画する
   */
  private async loadActiveTab(): Promise<void> {
    if (!this.selected) return;
    const reqId = ++this.requestId;
    const target = this.selected;
    const tab = this.activeTab;

    this.loading = true;
    this.render();

    const result = await fetchChannelTabPreview(target.href, tab, target.displayName);
    if (reqId !== this.requestId || this.selected?.channelKey !== target.channelKey) {
      return;
    }

    this.data = result;
    this.loading = false;
    this.resolveDescriptionTranslation(result.description);
    this.render();
  }

  /**
   * プレビューパネル内部のみを描画する（一覧ページ全体の再描画は行わない）
   */
  private render(): void {
    const panel = this.panelEl;
    const target = this.selected;
    if (!panel || !target) return;

    const frag = document.createDocumentFragment();

    // 1. ヘッダー（アバター＋チャンネル名リンク＋閉じるボタン）
    const header = document.createElement('div');
    header.className = 'ytc-sf-preview-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'ytc-sf-preview-title-group';

    if (target.avatarUrl) {
      const avatar = document.createElement('img');
      avatar.className = 'ytc-sf-preview-avatar';
      avatar.src = target.avatarUrl;
      avatar.alt = '';
      avatar.loading = 'lazy';
      titleGroup.appendChild(avatar);
    } else {
      const fallback = document.createElement('span');
      fallback.className = 'ytc-sf-preview-avatar-fallback';
      fallback.textContent = target.displayName.slice(0, 1).toUpperCase();
      titleGroup.appendChild(fallback);
    }

    const nameLink = document.createElement('a');
    nameLink.className = 'ytc-sf-preview-name';
    nameLink.href = target.href;
    nameLink.target = '_blank';
    nameLink.rel = 'noopener noreferrer';
    nameLink.textContent = this.data?.channelName || target.displayName;
    nameLink.title = nameLink.textContent;
    titleGroup.appendChild(nameLink);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ytc-sf-icon-btn ytc-sf-preview-close';
    closeBtn.title = '閉じる';
    closeBtn.setAttribute('aria-label', 'チャンネル詳細を閉じる');
    closeBtn.innerHTML = CLOSE_ICON_SVG;
    closeBtn.addEventListener('click', () => this.close());

    header.append(titleGroup, closeBtn);
    frag.appendChild(header);

    // 2. 説明欄
    const descSection = document.createElement('section');
    descSection.className = 'ytc-sf-preview-section';

    const descHeadingRow = document.createElement('div');
    descHeadingRow.className = 'ytc-sf-preview-heading-row';

    const descHeading = document.createElement('h3');
    descHeading.className = 'ytc-sf-preview-heading';
    descHeading.textContent = '説明欄';
    descHeadingRow.appendChild(descHeading);

    if (!this.loading && this.data?.description) {
      if (this.translatingDescription) {
        const statusEl = document.createElement('span');
        statusEl.className = 'ytc-sf-preview-translate-status';
        statusEl.textContent = '日本語に翻訳中...';
        descHeadingRow.appendChild(statusEl);
      } else if (this.isDescriptionTranslated && this.translatedDescription) {
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'ytc-sf-preview-translate-toggle';
        toggleBtn.textContent = this.showOriginalDescription ? '日本語を表示' : '原文を表示';
        toggleBtn.addEventListener('click', () => {
          this.showOriginalDescription = !this.showOriginalDescription;
          this.render();
        });
        descHeadingRow.appendChild(toggleBtn);
      }
    }

    const descBody = document.createElement('div');
    descBody.className = 'ytc-sf-preview-description';
    if (this.loading && !this.data) {
      descBody.classList.add('is-muted');
      descBody.textContent = '説明を読み込んでいます...';
    } else if (this.data?.description) {
      descBody.textContent =
        this.isDescriptionTranslated && this.translatedDescription && !this.showOriginalDescription
          ? this.translatedDescription
          : this.data.description;
    } else {
      descBody.classList.add('is-muted');
      descBody.textContent = '説明はありません';
    }

    descSection.append(descHeadingRow, descBody);
    frag.appendChild(descSection);

    // 3. 動画／ショート／ライブ配信 タブバー
    const tabBar = document.createElement('div');
    tabBar.className = 'ytc-sf-preview-tabs';
    tabBar.setAttribute('role', 'tablist');

    for (const tabInfo of TAB_LABELS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ytc-sf-preview-tab${this.activeTab === tabInfo.id ? ' is-active' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(this.activeTab === tabInfo.id));
      btn.textContent = tabInfo.label;
      btn.addEventListener('click', () => {
        if (this.activeTab === tabInfo.id && !this.loading) return;
        this.activeTab = tabInfo.id;
        void this.loadActiveTab();
      });
      tabBar.appendChild(btn);
    }
    frag.appendChild(tabBar);

    // 4. 新着5件リスト
    const listWrap = document.createElement('div');
    listWrap.className = 'ytc-sf-preview-list';

    if (this.loading) {
      const status = document.createElement('div');
      status.className = 'ytc-sf-preview-status';
      status.textContent = '読み込み中...';
      listWrap.appendChild(status);
    } else if (!this.data || this.data.items.length === 0) {
      const status = document.createElement('div');
      status.className = 'ytc-sf-preview-status';
      status.textContent = '該当するコンテンツはありません';
      listWrap.appendChild(status);
    } else {
      for (const item of this.data.items) {
        const link = document.createElement('a');
        link.className = `ytc-sf-preview-item${item.isShort ? ' is-short' : ''}`;
        link.href = item.watchUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'ytc-sf-preview-thumb-wrap';

        const img = document.createElement('img');
        img.className = 'ytc-sf-preview-thumb';
        img.src = item.thumbnailUrl;
        img.alt = item.title;
        img.loading = 'lazy';
        thumbWrap.appendChild(img);

        if (item.durationText) {
          const badge = document.createElement('span');
          badge.className = 'ytc-sf-preview-duration';
          badge.textContent = item.durationText;
          thumbWrap.appendChild(badge);
        }

        const meta = document.createElement('div');
        meta.className = 'ytc-sf-preview-item-meta';

        const title = document.createElement('div');
        title.className = 'ytc-sf-preview-item-title';
        title.textContent = item.title;
        title.title = item.title;
        meta.appendChild(title);

        if (item.publishedText) {
          const pub = document.createElement('div');
          pub.className = 'ytc-sf-preview-item-sub';
          pub.textContent = item.publishedText;
          meta.appendChild(pub);
        }

        link.append(thumbWrap, meta);
        listWrap.appendChild(link);
      }
    }

    frag.appendChild(listWrap);
    panel.replaceChildren(frag);
  }
}

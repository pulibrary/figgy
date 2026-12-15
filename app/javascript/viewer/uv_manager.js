/* global $ */
import { init as initUV, Events as UVEvents, IIIFURLAdapter } from 'universalviewer'
import 'universalviewer/dist/esm/index.css'
import CDLTimer from './cdl_timer'
import IIIFLogo from '../images/iiif-logo.svg'
import ResponsibleCollectionDescriptionIcon from '../images/statement.png'
import TakedownLogo from '../images/copyright.svg'
import LeafletViewer from './leaflet_viewer'
import TabManager from './tab_manager'
import React from 'react'
import ReactDOM from 'react-dom/client'
import Viewer from '@nulib/clover'
import '@nulib/clover/styles.css'

export default class UVManager {
  async initialize () {
    this.bindLogin()
    this.tabManager = new TabManager()
    this.tabManager.initialize()
    this.uvElement.hide()
    await this.loadViewer()
  }

  async loadViewer () {
    if (this.isFiggyManifest) {
      const result = await this.checkFiggyStatus()
      if (result.embed.status === 'unauthenticated' || result.embed.status === 'unauthorized') {
        return window.location.assign('/viewer/' + this.figgyId + '/auth')
      } else if (result.embed.status === 'authorized') {
        this.displayNotice(result)
        this.renderViewer(result)
        await this.buildLeafletViewer(result)
      }
      // The other possible state is "forbidden", which means there's no way
      // they're able to view this resource, don't even try.
    } else {
      return this.createUV()
    }
  }

  // Determine which viewer to render based on the media type
  renderViewer (graphqlData) {
    const mediaType = graphqlData.embed.mediaType
    if (mediaType === 'Video' || mediaType === 'Audio') {
      this.createClover(mediaType)
    } else {
      this.createUV()
    }
  }

  async checkFiggyStatus () {
    let url = '/graphql'
    if (this.authToken) {
      url = `${url}?auth_token=${this.authToken}`
    }
    const data = JSON.stringify({
      query: `{
        resource(id: "` + this.figgyId + `"){
          id,
          label,
          embed {
            type,
            content,
            status,
            mediaType
          },
          notice {
            heading,
            acceptLabel,
            textHtml
          }
        }
       }`
    })
    return fetch(url,
      {
        method: 'POST',
        credentials: 'include',
        body: data,
        headers: {
          'Content-Type': 'application/json'
        }
      }
    )
      .then((response) => response.json())
      .then((response) => response.data.resource)
  }

  displayNotice (graphqlData) {
    if (graphqlData.notice === null) { return }
    document.getElementById('notice-modal').classList.remove('d-none')
    const headingElement = document.getElementById('notice-heading')
    headingElement.innerHTML = graphqlData.notice.heading
    const textElement = document.getElementById('notice-text')
    textElement.innerHTML = graphqlData.notice.textHtml
    const acceptButton = document.getElementById('notice-accept')
    acceptButton.value = graphqlData.notice.acceptLabel
    acceptButton.addEventListener('click', (e) => {
      e.preventDefault()
      document.getElementById('notice-modal').classList.add('d-none')
    })
  }

  // Adds a tabbed viewer for Leaflet to show rasters, especially for mosaics.
  async buildLeafletViewer (graphqlData) {
    if (graphqlData.embed.mediaType !== 'Mosaic') { return }
    this.leafletViewer = new LeafletViewer(this.figgyId, this.tabManager)
    return this.leafletViewer.loadLeaflet()
  }

  createUV () {
    this.remapWindowOpen()
    this.bindResizeUV()
    this.tabManager.onTabSelect(() => setTimeout(() => this.resizeUV(), 100))
    this.uvElement.show()
    this.uv = initUV('uv', this.urlAdapter.getInitialData({ embedded: true }))

    // Keep the URL in sync with the viewer
    // https://github.com/UniversalViewer/universalviewer/blob/v4.4.4/src/index.html#L858
    this.urlAdapter.bindTo(this.uv)

    // Replace the configUri option from UV3 with this callback
    // https://github.com/UniversalViewer/universalviewer/blob/v4.4.4/manual/EVENTS.md#configure
    this.uv.on(UVEvents.CONFIGURE, ({ cb: callback }) => this.configureUV(callback))

    // Add viewer icons after UV loads a manifest. Needed because actions like
    // changing volumes loads a new manifest and UV redraws the footer.
    this.uv.on(UVEvents.CREATED, () => this.addViewerIcons())
    this.cdlTimer = new CDLTimer(this.figgyId)
    this.cdlTimer.initializeTimer()
    this.bindUvClick()
  }

  // Merges a figgy item's configuration into the UV default config.
  // Returns the default if a configuration link does not exist.
  configureUV (mergeConfig) {
    if (!this.configURI) { return }
    mergeConfig(this.fetchConfig())
  }

  // Retrevies a custom configuration from configURI
  async fetchConfig () {
    const response = await fetch(this.configURI)
    if (!response.ok) { throw new Error(`Unable to load viewer config: ${response.status}`) }
    return response.json()
  }

  // Universal Viewer uses window.open for download links, and we want to track
  // those. We can remap window.open so we can do that.
  remapWindowOpen () {
    const cachedOpen = window.open
    window.open = function (url, target, features) {
      const message = {
        event: "universal-viewer-download",
        data: { url: url }
      }

      window.parent.postMessage(message, "*");
      return cachedOpen(url, target, features)
    }
  }

  bindUvClick () {
    const uvElement = document.getElementById('uv')
    const uvClick = new Event("UniversalViewer Click", { bubbles: true });

    uvElement.addEventListener(
      "click",
      (event) => {
        uvElement.dispatchEvent(uvClick)
        const data = {
          x: event.x,
          y: event.y,
          target: event.target.outerHTML
        }
        const message = {
          event: "universal-viewer-click",
          data: data
        }

        window.parent.postMessage(message, "*");
      },
      false,
    );
  }

  createClover (mediaType) {
    this.forceHlsJs()
    const uvElement = document.getElementById('uv')
    // Show hidden viewer element
    uvElement.style.display = 'block'
    //Add clover-specific styling
    uvElement.classList.add('clover-viewer')
    const isAudio = mediaType !== 'Video'
    const clover = React.createElement(Viewer, {
      iiifContent: this.manifest,
      request: { credentials: 'include' },
      header: false,
      fill: true,
      defaultPanelOpen: isAudio
    })
    ReactDOM.createRoot(uvElement).render(clover)
    // For audio resources, open the contents section by default
    if (isAudio) this.openCloverPanelSection(uvElement, 'contents')
  }

  openCloverPanelSection (node, section) {
    // Create a MutationObserver to watch for the rendering of a panel section button.
    // If the button is rendered, then click it to open.
    const observer = new MutationObserver(() => {
      const selector = `button.clover-sections-button[data-value="${section}"]`
      const button = node.querySelector(selector)
      if (button) {
        button.click()
        observer.disconnect()
      }
    })
    // Run the mutation observer
    observer.observe(node, { childList: true, subtree: true })
    // Set a timeout to cancel the observer if the button is never rendered
    setTimeout(() => observer.disconnect(), 10000)
  }

  // Force Chrome to use HLS.js instead of native player.
  // Can be removed once the native Chrome HLS video player supports captions.
  forceHlsJs () {
    const originalCanPlayType = HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType = function (type) {
      if (/mpegurl/i.test(type)) return "";
      return originalCanPlayType.call(this, type);
    };
  }

  addViewerIcons () {
    const existingButton = document.querySelector('a.iiif-drag')
    const shareButton = document.querySelector('.footerPanel button.share')
    if (existingButton !== null || shareButton === null || shareButton.style.display === 'none') {
      return
    }
    const mobileShareButton = document.querySelector('.mobileFooterPanel button.share')
    // Pull link from the UV share popup.

    shareButton.parentNode.insertBefore(this.createTakedownElement(), shareButton.nextSibling)
    mobileShareButton.parentNode.insertBefore(this.createTakedownElement(), mobileShareButton.nextSibling)

    shareButton.parentNode.insertBefore(this.createStatementElement(), shareButton.nextSibling)
    mobileShareButton.parentNode.insertBefore(this.createStatementElement(), mobileShareButton.nextSibling)

    shareButton.parentNode.insertBefore(this.createIIIFDragElement(), shareButton.nextSibling)
    mobileShareButton.parentNode.insertBefore(this.createIIIFDragElement(), mobileShareButton.nextSibling)
    this.resizeUV()
  }

  createIIIFDragElement () {
    const link = document.querySelector('a.imageBtn.iiif').href
    const iconElement = document.createElement('a')
    iconElement.className = 'btn imageBtn iiif-drag'
    iconElement.href = link
    iconElement.target = '_blank'
    iconElement.innerHTML = `<img src="${IIIFLogo}" style="width:25px; height=25px;"/>`
    return iconElement
  }

  createTakedownElement () {
    const iconElement = document.createElement('a')
    iconElement.className = 'btn imageBtn takedown'
    // Title used for viewer button tooltips
    iconElement.title = 'Rights and Permissions'
    iconElement.href = 'https://library.princeton.edu/about/policies/copyright-and-permissions-policies'
    iconElement.target = '_blank'
    iconElement.innerHTML = `<img src="${TakedownLogo}" style="width:25px; height=25px;"/> <span id="takedown-rights">Rights and Permissions</span>`
    return iconElement
  }

  createStatementElement () {
    const iconElement = document.createElement('a')
    iconElement.className = 'btn imageBtn statement'
    // Title used for viewer button tooltips
    iconElement.title = 'Responsible Collection Description'
    iconElement.href = 'https://library.princeton.edu/about/responsible-collection-description'
    iconElement.target = '_blank'
    iconElement.innerHTML = `<img src="${ResponsibleCollectionDescriptionIcon}" style="width:25px; height=25px;"/> <span id="responsible-collection-description">Responsible Collection Description</span>`
    return iconElement
  }

  get figgyId () {
    return this.manifest.replace('/manifest', '').replace(/.*\//, '').replace(/\?.*/, '')
  }

  get authToken () {
    const url = new URL(this.manifest)
    const authToken = url.searchParams.get('auth_token')
    return authToken
  }

  get isFiggyManifest () {
    return this.manifest.includes('concern') && this.manifest.includes('/manifest')
  }

  get configURI () {
    if (this.isFiggyManifest) {
      return '/viewer/config/' + this.manifest.replace('/manifest', '').replace(/.*\//, '') + '.json'
    } else {
      return this.urlAdapter.get('config')
    }
  }

  resizeUV () {
    const windowWidth = window.innerWidth
    const windowHeight = window.innerHeight
    const titleHeight = $('#title').outerHeight($('#title').is(':visible'))
    let tabHeight = 0
    if ($('#tab-container').is(':visible')) {
      tabHeight = $('#tab-container').outerHeight(true)
    }
    this.uvElement.width(windowWidth)
    this.uvElement.height(windowHeight - titleHeight - tabHeight)
    this.uvElement.children('div').height(windowHeight - titleHeight - tabHeight)
    if (this.uv) { this.uv.resize() }
  }

  bindResizeUV () {
    $(window).on('resize', () => this.resizeUV())
    this.resizeUV()
  }

  bindLogin () {
    $('#login').click(function (e) {
      e.preventDefault()
      const child = window.open('/users/auth/cas?login_popup=true')
      const timer = setInterval(checkChild, 200)

      function checkChild () {
        if (child.closed) {
          clearInterval(timer)
          window.location.reload()
        }
      }
    })
  }

  get urlAdapter () {
    this._urlAdapter ||= new IIIFURLAdapter()
    return this._urlAdapter
  }

  get manifest () {
    return this.urlAdapter.get('manifest')
  }

  get uvElement () {
    return $('#uv')
  }
}

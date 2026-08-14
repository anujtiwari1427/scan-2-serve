// ============================================================
//  SCAN2SERVE — Multi-Tenant SaaS State Manager
// ============================================================

const SaasManager = {
  // Default values for standard tenant (Indian Restaurant)
  DEFAULT_ID: 'royalspice',
  
  // Extract tenant ID from query parameter or local storage
  getRestaurantId() {
    const urlParams = new URLSearchParams(window.location.search);
    let id = urlParams.get('restaurant');
    if (id) {
      id = id.toLowerCase().replace(/[^a-z0-9-_]/g, '');
      localStorage.setItem('scan2serve_current_restaurant', id);
      return id;
    }
    
    id = localStorage.getItem('scan2serve_current_restaurant');
    if (id) return id;
    
    return this.DEFAULT_ID;
  },

  // Fetch restaurant details from the server API
  async fetchRestaurantProfile(id) {
    try {
      const response = await fetch(`/api/restaurants/${id}`);
      if (!response.ok) {
        throw new Error('Restaurant not found on server');
      }
      return await response.json();
    } catch (err) {
      console.warn(`Could not fetch restaurant ${id} from server, using local fallback:`, err);
      // Fallback: If local storage has it, use it
      const localData = localStorage.getItem(`scan2serve_restaurant_profile_${id}`);
      if (localData) {
        return JSON.parse(localData);
      }
      
      // Ultimate fallback: Indian Restaurant default
      if (id === this.DEFAULT_ID) {
        return {
          id: this.DEFAULT_ID,
          name: "The Royal Spice",
          description: "Scan2Serve's flagship fine dining experience featuring authentic Indian cuisine.",
          themeColor: '#e65100',
          logo: 'assets/logo.png',
          menu: null // Will fall back to MENU_DATA in client
        };
      }
      return null;
    }
  },

  // Dynamically compute and inject CSS theme color variables
  applyThemeColor(themeColor) {
    if (!themeColor) return;
    
    // Parse hex color
    let hex = themeColor.replace('#', '');
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);

    // Compute lighter/darker shades
    const darken = (val, factor) => Math.max(0, Math.min(255, Math.round(val * factor)));
    const lighten = (val, factor) => Math.max(0, Math.min(255, Math.round(val + (255 - val) * factor)));
    
    const rD = darken(r, 0.75);
    const gD = darken(g, 0.75);
    const bD = darken(b, 0.75);

    const rL = lighten(r, 0.25);
    const gL = lighten(g, 0.25);
    const bL = lighten(b, 0.25);

    // Apply values to HTML element styles
    document.documentElement.style.setProperty('--green', themeColor);
    document.documentElement.style.setProperty('--green-light', `rgb(${rL}, ${gL}, ${bL})`);
    document.documentElement.style.setProperty('--green-dark', `rgb(${rD}, ${gD}, ${bD})`);
    document.documentElement.style.setProperty('--green-subtle', `rgba(${r}, ${g}, ${b}, 0.12)`);
    document.documentElement.style.setProperty('--green-border', `rgba(${r}, ${g}, ${b}, 0.35)`);
    document.documentElement.style.setProperty('--green-glow', `rgba(${r}, ${g}, ${b}, 0.22)`);
    document.documentElement.style.setProperty('--green-shadow', `rgba(${r}, ${g}, ${b}, 0.2)`);
  },

  // Propagate the current tenant ID across all navigation links on the page
  preserveTenantInLinks(restaurantId) {
    document.querySelectorAll('a').forEach(link => {
      try {
        const url = new URL(link.href, window.location.origin);
        // Exclude internal/external anchors and admin page (which has its own parameter filter)
        if (url.origin === window.location.origin && 
            !link.href.includes('#') && 
            !link.href.includes('owner.html') &&
            !link.href.includes('index.html')) {
          url.searchParams.set('restaurant', restaurantId);
          link.href = url.pathname + url.search;
        }
      } catch (e) {
        // Ignore invalid URLs
      }
    });
  },

  // Initialize the page with tenant branding and layout modifications
  async initPageBranding() {
    const restaurantId = this.getRestaurantId();
    const profile = await this.fetchRestaurantProfile(restaurantId);
    
    if (profile) {
      // 1. Apply colors
      this.applyThemeColor(profile.themeColor);
      
      // 2. Update page elements if they exist
      // Title
      if (document.title && restaurantId !== this.DEFAULT_ID) {
        document.title = `${profile.name} — Scan. Order. Enjoy.`;
      }
      
      // Restaurant Name elements
      document.querySelectorAll('.restaurant-name').forEach(el => {
        el.textContent = profile.name;
      });

      // Restaurant Description elements
      document.querySelectorAll('.restaurant-description').forEach(el => {
        el.textContent = profile.description;
      });

      // Restaurant Logo images
      document.querySelectorAll('.restaurant-logo').forEach(img => {
        if (profile.logo) {
          img.src = profile.logo;
          img.alt = profile.name;
        }
      });
      
      // 3. Preserve restaurant parameter in links
      this.preserveTenantInLinks(restaurantId);
    }
  }
};

// Auto-run branding on DOM load
document.addEventListener('DOMContentLoaded', () => {
  SaasManager.initPageBranding();
});

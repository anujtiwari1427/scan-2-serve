// ============================================================
//  SCAN2SERVE — Multi-Tenant SaaS State Manager
// ============================================================

const SaasManager = {
  // Default values for standard tenant (The Royal Spice)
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
      
      // Ultimate fallback: Royal Spice default
      return {
        id: this.DEFAULT_ID,
        name: "The Royal Spice",
        description: "Fine dining with authentic flavors and touchless table ordering.",
        themeColor: '#10b981',
        logo: 'assets/logo.png',
        menu: typeof MENU_DATA !== 'undefined' ? MENU_DATA : null
      };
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
    const r = parseInt(hex.substring(0, 2), 16) || 16;
    const g = parseInt(hex.substring(2, 4), 16) || 185;
    const b = parseInt(hex.substring(4, 6), 16) || 129;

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
    document.documentElement.style.setProperty('--primary', themeColor);
    document.documentElement.style.setProperty('--green', themeColor);
    document.documentElement.style.setProperty('--green-light', `rgb(${rL}, ${gL}, ${bL})`);
    document.documentElement.style.setProperty('--green-dark', `rgb(${rD}, ${gD}, ${bD})`);
    document.documentElement.style.setProperty('--green-subtle', `rgba(${r}, ${g}, ${b}, 0.12)`);
    document.documentElement.style.setProperty('--green-border', `rgba(${r}, ${g}, ${b}, 0.35)`);
    document.documentElement.style.setProperty('--green-glow', `rgba(${r}, ${g}, ${b}, 0.22)`);
    document.documentElement.style.setProperty('--green-shadow', `rgba(${r}, ${g}, ${b}, 0.25)`);
  },

  // Propagate the current tenant ID across navigation links on the page
  preserveTenantInLinks(restaurantId) {
    document.querySelectorAll('a').forEach(link => {
      try {
        const url = new URL(link.href, window.location.origin);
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
      if (profile.themeColor) {
        this.applyThemeColor(profile.themeColor);
      }
      
      document.querySelectorAll('.restaurant-name').forEach(el => {
        el.textContent = profile.name;
      });

      document.querySelectorAll('.restaurant-description').forEach(el => {
        el.textContent = profile.description;
      });

      document.querySelectorAll('.restaurant-logo').forEach(img => {
        if (profile.logo && profile.logo !== 'assets/logo.png') {
          img.src = profile.logo;
          img.alt = profile.name;
        }
      });
      
      this.preserveTenantInLinks(restaurantId);
    }
  }
};

// Auto-run branding on DOM load
document.addEventListener('DOMContentLoaded', () => {
  SaasManager.initPageBranding();
});

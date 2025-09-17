// Appearance Module - handles "favicon и настройки темы" accordion functionality
(function() {
'use strict';

// Module state variables
let appearanceDataInitialized = false;

// Dependencies injected from main popup.js
let appearanceMakeUrlClickable;

// Initialize the module with dependencies
function initAppearanceModule(dependencies) {
	appearanceMakeUrlClickable = dependencies.makeUrlClickable;
	console.log('Appearance module initialized');
}

// Display icons section (favicon, apple-touch-icon, etc.)
function displayIconsSection(metadata) {
	let iconsHtml = '';
	
	// Icons
	if (metadata.icons && metadata.icons.length > 0) {
		metadata.icons.forEach(icon => {
			const iconType = icon.rel === 'apple-touch-icon' ? 'Apple Touch Icon' :
							icon.rel === 'mask-icon' ? 'Safari Pinned Tab' :
							icon.rel === 'shortcut icon' ? 'Favicon' : 'Icon';
			
			iconsHtml += `
				<div class="meta-item">
					<span class="meta-label">${iconType}</span>
					<span class="meta-value">
						${appearanceMakeUrlClickable(icon.href)}
						${icon.sizes ? `<span class="meta-size">${icon.sizes}</span>` : ''}
						<img src="${icon.href}" alt="${iconType}" class="meta-icon js-hide-on-error">
					</span>
				</div>`;
		});
	} else {
		// Fallback to old favicon and apple-touch-icon if no icons array
		if (metadata.favicon) {
			iconsHtml += `
				<div class="meta-item">
					<span class="meta-label">Favicon</span>
					<span class="meta-value">
						${appearanceMakeUrlClickable(metadata.favicon)}
						<img src="${metadata.favicon}" alt="Favicon" class="meta-icon js-hide-on-error">
					</span>
				</div>`;
		}

		if (metadata.appleTouchIcon) {
			iconsHtml += `
				<div class="meta-item">
					<span class="meta-label">Apple Touch Icon</span>
					<span class="meta-value">
						${appearanceMakeUrlClickable(metadata.appleTouchIcon)}
						<img src="${metadata.appleTouchIcon}" alt="Apple Touch Icon" class="meta-icon js-hide-on-error">
					</span>
				</div>`;
		}
	}

	return iconsHtml;
}

// Display theme settings section
function displayThemeSection(metadata) {
	let themeHtml = '';
	
	// Theme settings
	if (metadata.themeColor || metadata.colorScheme) {
		themeHtml += `
			<div class="meta-item">
				<span class="meta-label">Theme</span>
				<span class="meta-value">
					<div class="theme-info">
						${metadata.themeColor ? `<div class="theme-color" style="background: ${metadata.themeColor};"></div>` : ''}
						<span class="theme-text">${metadata.themeColor ? metadata.themeColor : ''} ${metadata.colorScheme ? `(${metadata.colorScheme})` : ''}</span>
					</div>
				</span>
			</div>`;
	}

	return themeHtml;
}

// Display manifest section
function displayManifestSection(metadata) {
	let manifestHtml = '';
	
	// Manifest
	if (metadata.manifest) {
		manifestHtml += `
			<div class="meta-item">
				<span class="meta-label">Manifest</span>
				<span class="meta-value">${appearanceMakeUrlClickable(metadata.manifest)}</span>
			</div>`;
	}

	return manifestHtml;
}

// Initialize appearance accordion functionality
function initializeAppearanceAccordion() {
	const appearanceHtml = document.getElementById('appearanceHtml');
	const appearanceAccordionHeader = appearanceHtml.querySelector('.accordion-header');
	
	if (appearanceAccordionHeader) {
		appearanceAccordionHeader.addEventListener('click', () => {
			const content = appearanceAccordionHeader.nextElementSibling;
			const icon = appearanceAccordionHeader.querySelector('.accordion-icon');
			
			if (content.style.maxHeight) {
				content.style.maxHeight = null;
				icon.textContent = '▼';
			} else {
				content.style.maxHeight = content.scrollHeight + "px";
				icon.textContent = '▲';
			}
		});
	}
}

// Attach JS error handlers to hide broken images (CSP-safe)
function attachImageErrorHandlers(root) {
	try {
		const imgs = (root || document).querySelectorAll('img.js-hide-on-error');
		imgs.forEach(img => {
			img.addEventListener('error', function() { this.style.display = 'none'; });
		});
	} catch (_) {}
}

// Main display function for appearance data
function displayAppearanceData(metadata) {
	const appearanceHtml = document.getElementById('appearanceHtml');
	let appearanceHtmlContent = '';

	// Appearance section
	appearanceHtmlContent += `<div class="appearance-section">
		<div class="meta-group">
			<div class="meta-group-title accordion-header">favicon и настройки темы <span class="accordion-icon">▼</span></div>
			<div class="accordion-content">
				<div class="meta-section">`;

	// Add icons section
	appearanceHtmlContent += displayIconsSection(metadata);

	// Add theme section
	appearanceHtmlContent += displayThemeSection(metadata);

	// Add manifest section
	appearanceHtmlContent += displayManifestSection(metadata);

	appearanceHtmlContent += `</div></div></div></div>`;

	// Display appearance metadata
	appearanceHtml.innerHTML = appearanceHtmlContent;

	// Initialize accordion functionality
	initializeAppearanceAccordion();
	// Bind CSP-safe error handlers
	attachImageErrorHandlers(appearanceHtml);
}

// Export module API
window.AppearanceModule = {
	initAppearanceModule: initAppearanceModule,
	displayAppearanceData: displayAppearanceData,
	displayIconsSection: displayIconsSection,
	displayThemeSection: displayThemeSection,
	displayManifestSection: displayManifestSection,
	initializeAppearanceAccordion: initializeAppearanceAccordion
};

})(); 
UUID := huddle@danielbrai.dev
BUILD := build
DIST := dist
ZIP := $(DIST)/$(UUID).shell-extension.zip
SASS := pnpm exec sass --no-source-map --style=expanded

.PHONY: build pack install uninstall install-mcp check clean

build: clean
	pnpm exec tsc -p tsconfig.build.json
	# type-only modules compile to an empty export and nothing loads them
	find $(BUILD) -name '*.types.js' -delete
	$(SASS) styles/stylesheet-dark.scss $(BUILD)/stylesheet-dark.css
	$(SASS) styles/stylesheet-light.scss $(BUILD)/stylesheet-light.css
	$(SASS) styles/accent.scss $(BUILD)/accent.css
	# GNOME 45 only looks for stylesheet.css
	cp $(BUILD)/stylesheet-dark.css $(BUILD)/stylesheet.css
	cp metadata.json $(BUILD)/
	cp -r icons $(BUILD)/
	mkdir -p $(BUILD)/schemas
	cp schemas/*.gschema.xml $(BUILD)/schemas/
	glib-compile-schemas $(BUILD)/schemas

pack: build
	mkdir -p $(DIST)
	rm -f $(ZIP)
	cd $(BUILD) && zip -qr ../$(ZIP) . -x 'schemas/gschemas.compiled'

install: pack
	gnome-extensions install --force $(ZIP)

install-mcp:
	cargo build --release --locked --manifest-path mcp/Cargo.toml
	install -Dm755 mcp/target/release/huddle-mcp $(HOME)/.local/bin/huddle-mcp

uninstall:
	gnome-extensions uninstall $(UUID)

check:
	pnpm check

clean:
	rm -rf $(BUILD)

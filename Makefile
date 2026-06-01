# Fetch cursor-server tarball for the current installed Cursor version.
# Must be run before building the devcontainer image, and re-run when upgrading Cursor.
.PHONY: fetch-cursor-server
fetch-cursor-server:
	$(eval COMMIT := $(shell python3 -c "import json; print(json.load(open('/Applications/Cursor.app/Contents/Resources/app/product.json'))['commit'])"))
	curl -fsSL "https://cursor.blob.core.windows.net/remote-releases/$(COMMIT)/vscode-reh-linux-arm64.tar.gz" \
	    -o .devcontainer/cursor-server.tar.gz
	@echo "Fetched cursor-server for commit $(COMMIT)"

# OrbStack fallback: if Cursor is still stuck after rebuild, run this from a host
# terminal then do Remote > Close Remote Connection → Reopen in Container.
.PHONY: cursor-server
cursor-server:
	@CONTAINER=$$(docker ps -q --filter label=devcontainer.local_folder=$$(pwd)); \
	[ -n "$$CONTAINER" ] || { echo "No devcontainer running"; exit 1; }; \
	docker exec $$CONTAINER /bin/sh -c '\
		COMMIT=$$(ls /root/.cursor-server/bin/ | head -1); \
		cp -rn /root/.cursor-server/bin/$$COMMIT /vscode/vscode-reh-linux-arm64 2>/dev/null || true; \
		echo "cursor-server mirrored to /vscode/ for commit $$COMMIT"' && \
	echo "Done. In Cursor: Remote > Close Remote Connection → Reopen in Container"

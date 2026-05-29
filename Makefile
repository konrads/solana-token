# OrbStack workaround: Cursor's server injection fails with OrbStack's Docker API.
# After "Rebuild Container" gets stuck at "Opening Remote...", run this target
# from a host terminal, then do Remote > Close Remote Connection → Reopen in Container.
.PHONY: cursor-server
cursor-server:
	@CONTAINER=$$(docker ps -q --filter label=devcontainer.local_folder=$$(pwd)); \
	[ -n "$$CONTAINER" ] || { echo "No devcontainer running"; exit 1; }; \
	docker exec $$CONTAINER /bin/sh -c '\
		cp -rn /opt/cursor-server/vscode-reh-linux-arm64 /vscode/ 2>/dev/null || true; \
		COMMIT=$$(python3 -c "import json; print(json.load(open(\"/vscode/vscode-reh-linux-arm64/product.json\"))[\"commit\"])"); \
		mkdir -p /root/.cursor-server/bin; \
		ln -sfn /vscode/vscode-reh-linux-arm64 /root/.cursor-server/bin/$$COMMIT'; \
	echo "Done. In Cursor: Remote > Close Remote Connection → Reopen in Container"

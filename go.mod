module github.com/ostendorf-cloud/gitcd

go 1.27

// Other tasks write to these folders while "task check" runs, see AGENTS.md.
ignore (
	./dist
	node_modules
)

require gopkg.in/yaml.v3 v3.0.1

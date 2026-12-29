# Changelog

## [1.7.1](https://github.com/GG-Angel/overplayed/compare/v1.7.0...v1.7.1) (2026-12-29)


### Bug Fixes

* **web:** keep the playlist list in place on sort in Firefox ([f7c611b](https://github.com/GG-Angel/overplayed/commit/f7c611b0bc738fd830f6acf480cab22a1731cdd0))

## [1.7.0](https://github.com/GG-Angel/overplayed/compare/v1.6.0...v1.7.0) (2026-12-29)


### Features

* **web:** keep the navbar at the top while scrolling ([#197](https://github.com/GG-Angel/overplayed/issues/197)) ([d1ed36a](https://github.com/GG-Angel/overplayed/commit/d1ed36a01ce31f4a0334ddf9a1766c26a5f1f7f8))
* **web:** make swiping cards feel more natural ([#200](https://github.com/GG-Angel/overplayed/issues/200)) ([8f50378](https://github.com/GG-Angel/overplayed/commit/8f50378615b1ace31bddbf940e545ee2f3803dad))


### Performance Improvements

* **web:** cache the settings waveform preview ([#195](https://github.com/GG-Angel/overplayed/issues/195)) ([2f27329](https://github.com/GG-Angel/overplayed/commit/2f27329336cd671cac5ef907c9bcd5cd07dc72c2))

## [1.6.0](https://github.com/GG-Angel/overplayed/compare/v1.5.1...v1.6.0) (2026-12-28)


### Features

* **web:** add autoplay and review defaults, and stop the review page from shifting ([#193](https://github.com/GG-Angel/overplayed/issues/193)) ([e94b00c](https://github.com/GG-Angel/overplayed/commit/e94b00c5e9955c33f39e8185d7988d42439d80dd))

## [1.5.1](https://github.com/GG-Angel/overplayed/compare/v1.5.0...v1.5.1) (2026-12-28)


### Bug Fixes

* **web:** smooth the landing demo's swipes, uncover the pile's border, and quiet the skeletons ([#191](https://github.com/GG-Angel/overplayed/issues/191)) ([3d8d547](https://github.com/GG-Angel/overplayed/commit/3d8d54718594804bbc7f9b9fa691df0c9ebfff34))

## [1.5.0](https://github.com/GG-Angel/overplayed/compare/v1.4.0...v1.5.0) (2026-12-28)


### Features

* **ui:** redesign the landing and access pages, polish review and statistics ([#188](https://github.com/GG-Angel/overplayed/issues/188)) ([ff2403a](https://github.com/GG-Angel/overplayed/commit/ff2403ab93c71d6476646f545c3e60c3220069c8))


### Bug Fixes

* **api:** sort playlists cut in descending order ([c1df4df](https://github.com/GG-Angel/overplayed/commit/c1df4df0ef479bd34d01bbb188b4fb79fda92212))
* **api:** upgrade mako to resolve a path traversal advisory ([#190](https://github.com/GG-Angel/overplayed/issues/190)) ([3726bc4](https://github.com/GG-Angel/overplayed/commit/3726bc4def2bc6573aba0285014c9e8563351ffc))
* **web:** submit swipes from the review page and tidy the decade chart ([#187](https://github.com/GG-Angel/overplayed/issues/187)) ([dd72855](https://github.com/GG-Angel/overplayed/commit/dd728551e23e212cf2c7d7cb3e774b4c382a3e4c))

## [1.4.0](https://github.com/GG-Angel/overplayed/compare/v1.3.0...v1.4.0) (2026-12-28)


### Features

* redesign the statistics page ([#185](https://github.com/GG-Angel/overplayed/issues/185)) ([b1d67ce](https://github.com/GG-Angel/overplayed/commit/b1d67ce19ffe96c7e42ebc763c60232df145898a))
* **web:** add waveform settings ([#181](https://github.com/GG-Angel/overplayed/issues/181)) ([9d7c71d](https://github.com/GG-Angel/overplayed/commit/9d7c71d3d3e7186c49197e2fe87f6968db175e9c))


### Bug Fixes

* **web:** download each track preview once ([#180](https://github.com/GG-Angel/overplayed/issues/180)) ([7e7d268](https://github.com/GG-Angel/overplayed/commit/7e7d2686d1dd4bad1a355e456ca636dfe25a117f))

## [1.3.0](https://github.com/GG-Angel/overplayed/compare/v1.2.0...v1.3.0) (2026-12-26)


### Features

* **web:** add a sideways phone layout to the swipe page ([#162](https://github.com/GG-Angel/overplayed/issues/162)) ([5fba456](https://github.com/GG-Angel/overplayed/commit/5fba456f7d4e120e624f75973ef39a4c1ef677f7))
* **web:** make the swipe page comfortable on phones ([#161](https://github.com/GG-Angel/overplayed/issues/161)) ([8a0f735](https://github.com/GG-Angel/overplayed/commit/8a0f735e35808efb93d4482926fc69ce8d05dc62))
* **web:** show recent swipes when hovering the progress bar ([#160](https://github.com/GG-Angel/overplayed/issues/160)) ([be0a4d4](https://github.com/GG-Angel/overplayed/commit/be0a4d4aaa85f317f3ae6c93dc1737cb018f4cf9))


### Bug Fixes

* **api:** keep loading playlists when Spotify leaves out data ([#165](https://github.com/GG-Angel/overplayed/issues/165)) ([3033884](https://github.com/GG-Angel/overplayed/commit/303388450bdda14682f2029352f277f937c77263))
* **api:** recover from outages and alert on problems ([#164](https://github.com/GG-Angel/overplayed/issues/164)) ([81b917d](https://github.com/GG-Angel/overplayed/commit/81b917d01903017cdc232ef793ed3e9b4a98ef61))
* correct Redis login and use mocked services in dev ([#158](https://github.com/GG-Angel/overplayed/issues/158)) ([2c8ead4](https://github.com/GG-Angel/overplayed/commit/2c8ead4c85cdb054775c57e1e16d62fc16c03cda))
* **deps:** update packages with known vulnerabilities ([#167](https://github.com/GG-Angel/overplayed/issues/167)) ([82218d4](https://github.com/GG-Angel/overplayed/commit/82218d4e001f03ea42b1b2d17b54b99bac53cd5f))

## [1.2.0](https://github.com/GG-Angel/overplayed/compare/v1.1.1...v1.2.0) (2026-12-25)


### Features

* **web:** pile up removed tracks behind the success message ([#156](https://github.com/GG-Angel/overplayed/issues/156)) ([d52fa61](https://github.com/GG-Angel/overplayed/commit/d52fa61f3fba2671457b2012695ad1636a985b6b))

## [1.1.1](https://github.com/GG-Angel/overplayed/compare/v1.1.0...v1.1.1) (2026-12-25)


### Bug Fixes

* **api:** date swipe sessions correctly and skip items that aren't tracks ([#153](https://github.com/GG-Angel/overplayed/issues/153)) ([a8c67f3](https://github.com/GG-Angel/overplayed/commit/a8c67f3e2243457d8e829a2998dc4aa807632494))

## [1.1.0](https://github.com/GG-Angel/overplayed/compare/v1.0.0...v1.1.0) (2026-12-25)


### Features

* **web:** serve pages as Next.js routes ([#149](https://github.com/GG-Angel/overplayed/issues/149)) ([cee53db](https://github.com/GG-Angel/overplayed/commit/cee53db08115764efcdd4df1c4962dd62777bce5))

## 1.0.0 (2026-12-25)


### Features

* **auth:** log in with Better Auth on Next.js ([#145](https://github.com/GG-Angel/overplayed/issues/145)) ([f50854b](https://github.com/GG-Angel/overplayed/commit/f50854bfc43e927c981a53c978ddbff45edbbf8c))

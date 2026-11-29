# Published game repair source

The catalog stores complete versioned packages. These diffs preserve the
changed source for games whose full packages are maintained in the catalog.

| Game | Base version | Game ID |
| --- | --- | --- |
| Senet | 4 | `5292ce7b-b39c-4a1c-a652-473a1e5a5881` |
| Sittuyin | 4 | `05029c9d-c266-426e-b96c-b6dac311d90c` |
| Uno | 5 | `b167b753-0bde-4ce8-960b-063b658bcce4` |
| Checkers | 3 | `04aad4ba-8cf6-4dd5-8d65-9dead4dab5ee` |
| Checkers fade | 4 | `04aad4ba-8cf6-4dd5-8d65-9dead4dab5ee` |
| Tic-Tac-Toe | 4 | `3a3c1981-77a3-4fc4-83c5-a37ff604c240` |
| Poker | 4 | `52558ab7-e15e-4295-832a-31088ccd2ad1` |
| Battleship | 3 | `c0db7c63-6643-4643-91c6-c22f4f0a0ced` |
| Chess | 5 | `5ceeb4a4-da2f-4218-884e-d485968d9c78` |
| Alhambra | 5 | `7f8dde79-ad30-4047-a9fa-9616b410c5df` |
| Alhambra | 6 | `7f8dde79-ad30-4047-a9fa-9616b410c5df` |
| Clue Master Detective | 3 | `440d928a-1ea4-4725-b791-3a3fb2f8c0b2` |
| Uno | 6 | `b167b753-0bde-4ce8-960b-063b658bcce4` |
| Pig (30 points) | 4 | `e88b208a-a60f-47f2-954e-84fb2e03985a` |
| Codenames | 3 | `43c459a8-10f6-42ff-a147-32a16eb1d916` |
| American Mahjong | 4 | `8c2b39bd-b75c-4178-93fd-52a5f09af0f2` |
| Monopoly City | 4 | `1a94829a-e417-4c3f-b344-c6581412dcb7` |
| Quoridor | 2 | `9edbc3e1-03d3-4a05-9861-ad64372bd133` |

To reproduce a repair, export the base package and write
`declarative_ui.ui_code` to `ui.js`. For Senet, also write `server_code` to
`server.js` and serialize `unit_tests` to `unit_tests.json` as UTF-8 JSON with
two-space indentation and a trailing newline. For Checkers, write the first
image’s SVG to `cover.svg`. For Tic-Tac-Toe, serialize
`declarative_ui.piece_types` to `piece_types.json` and the
`all_state_public` field to `metadata.json`.
For the other patches, extract the matching fields for the files listed in the diff.
Serialize JSON with two-space indentation and unescaped Unicode.
Normalize each source file to
one final newline before applying the corresponding diff with
`git apply --unidiff-zero`. Put the amended fields back into the package and
follow the [game update workflow](../../GAME_DEVELOPMENT_GUIDE.md).

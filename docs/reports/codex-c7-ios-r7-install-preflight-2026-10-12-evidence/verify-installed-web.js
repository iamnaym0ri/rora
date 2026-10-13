// Local installed-bundle verification only: reads bundled files, no API, storage writes or navigation.
const expected = [
  {
    "path": "assets/1-C5gXzlRd.png",
    "sha256": "50e00a1fbfb81bf032f85692d1788bd3e55e633cbc08c1f0710c9b6186937e1f"
  },
  {
    "path": "assets/DesignStudioRuntime-CGHB8oGl.js",
    "sha256": "f166382c4dd60b8fe2030e0a4b39c3ece2f88b2159fdc38ae5154aff57a6e216"
  },
  {
    "path": "assets/DesignStudioRuntime-s-_s0vOR.css",
    "sha256": "e90d8a949c9defa6ff5c0683b6ed457c8b573a93d1557df7f2d2411479774c5d"
  },
  {
    "path": "assets/DraftPreviewRoute-DifuXGvN.js",
    "sha256": "5d05e81e2a7db0e20fa061d2c08c85b57b8cb42baf5073849f8d2a793444120d"
  },
  {
    "path": "assets/RoraSM-BKTRAio9.png",
    "sha256": "73101a2fcbf60cbe869a7b47ba3f14ad266358e13bb5e095bae8d518b72be952"
  },
  {
    "path": "assets/anime-DMRHfVvd.jpg",
    "sha256": "3a2733d57d37d4832d6f38b93df1b1194f20bb17d7757ae7eb3e239543c29f58"
  },
  {
    "path": "assets/anime2-BSVLngeF.gif",
    "sha256": "4b9f79dccd96a1e9d19d00d473571568a10988bb28a061a8d259da4a786b29ac"
  },
  {
    "path": "assets/artistPreview-CviimsfZ.js",
    "sha256": "2c856ee3bc364847105e98fc042480a8e28bb6ffab0d75cc59c1d8b7819d7f79"
  },
  {
    "path": "assets/boolean.toggle.v1-DRWJCCsr.js",
    "sha256": "67c73c761711e917843f9612b47d75957c48c4e9ea484d197dea19d19736988b"
  },
  {
    "path": "assets/car-Cg51ve8s.gif",
    "sha256": "848be77ce111be500b942979344b9f32fea4a2ee839f226124f38bebbba0ce13"
  },
  {
    "path": "assets/car-DCNFT12X.jpg",
    "sha256": "7bba01efb7a96a8439dc59eda4a15cada4be2d0ef20a63ce73eea732d142e6a3"
  },
  {
    "path": "assets/channelHubPreviewPrimitives-Bilx6z95.js",
    "sha256": "9e85d25023c58924aad857426d4d35f690ba5b7895cb72a3582807c5170636fa"
  },
  {
    "path": "assets/channelNodePreview-Cs7s9zJv.js",
    "sha256": "5be950c9ef159c1ad46470b0278ae9f9230816bb0c128c09380d3e7a8b7a0b87"
  },
  {
    "path": "assets/color.palette.v1-DdgUYYNs.js",
    "sha256": "c1ddb4b3eb3396c2febac0cf3257df592b406bd2a35d31d254d7724b8d88ab28"
  },
  {
    "path": "assets/color.solid.v1-mKpJgmKG.js",
    "sha256": "8783ad542891108ca867a0315d09049e45689569a5f0aff65154f27c7d7393ed"
  },
  {
    "path": "assets/colorControls-DuOfiH81.js",
    "sha256": "f8f70b7a4ae50cf8272984f64343f41547eefaeac751076c231d9bd6edd2469e"
  },
  {
    "path": "assets/composerPreview-DlUmgfPq.js",
    "sha256": "34ca7a684f04d9b5c3995445d83188dbfc7fc4cdda4c2358e6523d36cf72254b"
  },
  {
    "path": "assets/composerPreview-lauPApAp.js",
    "sha256": "115a24a5a11d091e30105b6b5c43ae7178d60b05224571823ac05f878200c729"
  },
  {
    "path": "assets/compositionPreview-BsMJE7W7.js",
    "sha256": "e0c8dbfebcdc7682dadaebe777072937c58d640398cd4de89d002339030f9d93"
  },
  {
    "path": "assets/compositionPreview-WJUTosJG.js",
    "sha256": "cf13f5e3a37ad9e1078d364d4b6e90bbf04d0a83ac0d4577b58dbb4cc76c4710"
  },
  {
    "path": "assets/compositionSurfacePreview-D-KvA33T.js",
    "sha256": "b915a8bd02a878d14704dbb53812da33f77d2e546e79408c9a2160a93ebc42a7"
  },
  {
    "path": "assets/contextPanePreview-DCp_p373.js",
    "sha256": "2d920788b1c2503805a8b4429cf4dfe26e9a67404c0aed0e0ffc15e9e9fd8703"
  },
  {
    "path": "assets/controlPrimitives-BtNmA2uD.js",
    "sha256": "02daca61ac9dcab09c485e4a9ee820fd28b7cfad885567e56d9e220362cefdb7"
  },
  {
    "path": "assets/domainMastPreview-BK1R_gFo.js",
    "sha256": "aaf5e0004aabe77664460fe10ebd258a04d604b7bea9f03c2b26cb65d8c20baa"
  },
  {
    "path": "assets/enum.segmented.v1-C02SDPll.js",
    "sha256": "36949be39db1e6fe94dedeb5392c272985239135f900a0a443a5831d6794f609"
  },
  {
    "path": "assets/enum.select.v1-DWAgsH_O.js",
    "sha256": "55d17012c4b53b6502bf15e860d747aa429870ff542f2e8eb1bda906919eb1b3"
  },
  {
    "path": "assets/enumControls-CpwNsQr4.js",
    "sha256": "13669e28b60b5396e51fc952c1c241cc9b763a5c8a74d901ece025934ac1520b"
  },
  {
    "path": "assets/featuringHeadingPreview-Dv5jhkmQ.js",
    "sha256": "a63abc65c7e2a3d98c872d62760783c92c088426d16e6086e382d0b2c071871f"
  },
  {
    "path": "assets/feed-msBbOH2-.png",
    "sha256": "273c9601e81c3855c198fc0032fa88c3e20b250d2e4daff21a2aebcf08cc5cc9"
  },
  {
    "path": "assets/floorPreview-gNIV6ptO.js",
    "sha256": "2ee080b02282d0ad2a2b6b4d861a5a1ed64b0d163e36999518f35c87bad7b9e6"
  },
  {
    "path": "assets/grunge-As8XaJ4t.jpg",
    "sha256": "fea2fa60054d18f8d8ab36a65a3fb1d8462d465b93f0752552f9827bc397a05c"
  },
  {
    "path": "assets/grunge2-BOlfyOsP.gif",
    "sha256": "267e185f04e2e9dae01cd99ca544e660f250e574202363f62c366a763aac7b2a"
  },
  {
    "path": "assets/homeRailPreview-Bbev7DVj.js",
    "sha256": "668f3b86574de6b7f15190501324503fc827b91123280c8cf285d97d11729ad1"
  },
  {
    "path": "assets/index-B49e33nv.js",
    "sha256": "92355f1b583a79a44f5d05ee392e7d374725eafd058b251b3ac663baf674c750"
  },
  {
    "path": "assets/index-CYrF-Hds.css",
    "sha256": "0e01ec694543b728bbbb605f6ade9e3f2e1342239bb7f2162e7aa6b266aa387e"
  },
  {
    "path": "assets/inherit.reset.v1-DsxXADiu.js",
    "sha256": "5ab7f8b6b648d446946b333c5e53dc25a0e563d8eaaee97a6b2eaa65c20197f1"
  },
  {
    "path": "assets/length.range.v1-Cd558tMm.js",
    "sha256": "823d8a1fc088c65421898fcfdb72b5580b8a14b50c39a5cb63565fad31c4dfed"
  },
  {
    "path": "assets/messages-pOMm6UA2.png",
    "sha256": "575b2a074942c4d6d83d20c042e34b0c7dddd2144568edb944eba001ed61de9b"
  },
  {
    "path": "assets/number.range.v1-1PyReGub.js",
    "sha256": "e6eae999ee67928d0a2102a49f323fcb6108c86aa27f095ed321278fbbb6554a"
  },
  {
    "path": "assets/overview-BaVPC4ei.png",
    "sha256": "d02fdfebbd5363030522b071838ac5e18deb5cb388203fbca09f97df693d15b3"
  },
  {
    "path": "assets/paint.surface.v1-CLtNvFFx.js",
    "sha256": "ed92dcdbf19e28143715505019d6669e8e37769846f0fc4bda61074b2bbb1db7"
  },
  {
    "path": "assets/profile-D4f79lfP.png",
    "sha256": "098ab5054f6655b47e07e0626ffb54242fc0c919fe652fa99584eee2c06a55ec"
  },
  {
    "path": "assets/profileOverlayPreview-Ddz9aM8f.js",
    "sha256": "0b54c8972fcca97eb1a3ae49b55129263997f55bf91e8c0161afbc0f5fa77c32"
  },
  {
    "path": "assets/radius.range.v1-DCsXvHVA.js",
    "sha256": "4af22105995826aca87fc6c24c25cb227e18b0ab197afbd23b047adac5fffcb1"
  },
  {
    "path": "assets/railSectionsPreview-g1bBbiFu.js",
    "sha256": "6894fbbd9a7d412a505332272f20c2e478ad05f9b19c8b202732e2827b4e63f8"
  },
  {
    "path": "assets/rangeControls-DX-q9HVT.js",
    "sha256": "76e8d2d3ea0be27c895be68b0839b145f64441627bffc0e59f386244473c315e"
  },
  {
    "path": "assets/readerCompositionPreview-CRR1UbOP.js",
    "sha256": "f0ee5c22effb6b73ecb984d7d517b8338ea7b36aa2c51d4c3e12856580a330eb"
  },
  {
    "path": "assets/readerCuratorPreview-_VneYkYA.js",
    "sha256": "dad506ad552030f59cf628082adc9e3eac2d1ea28ea06049e6d6701e8f64e750"
  },
  {
    "path": "assets/readerDiscussionPreview-BsZI49XJ.js",
    "sha256": "99f9098e31084ccd01bb1df68538e2f2cd6aed931c3d75c02d5b877bef00a699"
  },
  {
    "path": "assets/readerFeaturedPreview-C3whukVV.js",
    "sha256": "a49ae31f815065e62d995a1f15ff568245e80396d6aa85eadf599bc6dfef5b34"
  },
  {
    "path": "assets/readerIdentityPreview-CYegYmvy.js",
    "sha256": "d055af788c0dfdaf1c7847f4266b542ec326947ec61e0854f9dc0cf3e6463e8a"
  },
  {
    "path": "assets/readerMastPreview-PktD63Rw.js",
    "sha256": "60e2a726c5bb9e44f3b0b12086657802ec0fd138929328a0ec812d04a76a1ea3"
  },
  {
    "path": "assets/readerPreviewPrimitives-DVnXnsQJ.js",
    "sha256": "ce6160d2ae550c100646887d318f57b6432ac114ba276e8265dee2301323760d"
  },
  {
    "path": "assets/readerShellPreview-CRKzAMam.js",
    "sha256": "ed4e2facd9776f025111b4765d75df3374c5c973b59bfdcb1efe446c847b701f"
  },
  {
    "path": "assets/readerTopicRailPreview-CNQ-jAD4.js",
    "sha256": "cce123f5ea8cce45c8cd16c4749c183d0e29f2c3d074141eac269b71279b8943"
  },
  {
    "path": "assets/readerWorksPreview-xmqp-mSg.js",
    "sha256": "f33e779f98ea53d98ab2b1334393b88b81103141653945eefa4a8765add46d97"
  },
  {
    "path": "assets/resource.image.v1-bdX6kWdh.js",
    "sha256": "ed88a1fc0561573a11f3cf98f04728074073d63203593f0469fd81e10ea80a32"
  },
  {
    "path": "assets/seriesPreview-C8azuSPp.js",
    "sha256": "eb47ff667664db0d3fa8aedf88fc7182d2e90d1e7178e5761bcc3adc5256ea50"
  },
  {
    "path": "assets/shadow.preset.v1-CjgUV2m3.js",
    "sha256": "c991d03d01bdd18fadde1b4030e5e117ab26b9ed612bb3e55fa8da88a24e9954"
  },
  {
    "path": "assets/showcasePreviewPrimitives-BaQ0dRb0.js",
    "sha256": "f229addb512980b76fef6ea3cbb9a1b3a662e89f0918fa519288f464eef5db34"
  },
  {
    "path": "assets/showcaseShellPreview-DE5nx34l.js",
    "sha256": "532fc4a3454a73ca914d213a36aff9e8ff63a7587c1d6b42de1cf75183d7b22b"
  },
  {
    "path": "assets/spacing.range.v1-DawAP6n8.js",
    "sha256": "19db2ab5ff2ed2af8c10450a4dd55c1e7355cb8f4dc7fcabd235bbba280e31b0"
  },
  {
    "path": "assets/stagePreview-B2H2_8xa.js",
    "sha256": "85212e0ce1393ae418761e8f8eb4a5c1d3ec26fa7ebe163f8e06112b33c6833d"
  },
  {
    "path": "assets/star-Dh0mySMb.png",
    "sha256": "953a3a2499a016738df359f61f90e8c02fe8aee5a57076d52c0321b26cc337b3"
  },
  {
    "path": "assets/studioMaterialsPreview-DkSid1kx.js",
    "sha256": "7541ba91197b06cad349adb327bf3b493cc046d08d1213791eb70f2fafc854cf"
  },
  {
    "path": "assets/tech-BLBHJ_L3.jpg",
    "sha256": "286f85ce2d7ddbf4ed0dcc1f9eceff1fdee38990a3712140718a5f9777b3c473"
  },
  {
    "path": "assets/tech-mdw9DoQN.gif",
    "sha256": "7eb675ea71c1d2e9a935bf6fcd06721041de140561f6443d384214e5f488cab5"
  },
  {
    "path": "assets/typography.family.v1-95qDOmeH.js",
    "sha256": "f20c2708cd601e9b2e880426d3dc333664e61b6de0ad16c5dd75dc3757650bfb"
  },
  {
    "path": "assets/typography.weight.v1-BzT-n4tY.js",
    "sha256": "de602e93bce5d7bd8b216eb5d659b9ce2daf923bf3337fad3961ae906bd7a60d"
  },
  {
    "path": "assets/typographyControls-C3cZQ_Qc.js",
    "sha256": "3d70f1fcaf012def4ed1087c0b7c6abc3e9272bfbfba683de4d081bcd71b486a"
  },
  {
    "path": "assets/vendor-lFmQbSM2.js",
    "sha256": "7e6f1c0b3b40198be684260bdb01e3c5e8a863886de38e4a011c095af226852c"
  },
  {
    "path": "assets/verseIdentityPreview-CgKESfnI.js",
    "sha256": "33048e38aa5489916def22a0469e0b1495cba24e4c1a8bcf7a8113fb946b0b13"
  },
  {
    "path": "assets/verseShellPreview-wZLW2QTb.js",
    "sha256": "93c217599415b9954baeeffca017d54111c12d550183ab8a9f4346f57dd9b2b8"
  },
  {
    "path": "assets/verses-6fkRDvQJ.png",
    "sha256": "fac3b54ec86d74c68553011acf0107ec91c581f77127292b3c8a30f63b836da8"
  },
  {
    "path": "assets/wallCanvasPreview-7t18j24a.js",
    "sha256": "98d54a062c91bb384eedfdb6fd03bc4cc2b6e08f61a17830c9fc31fbea00cb10"
  },
  {
    "path": "assets/workDetailStoryPreview-pBZYBbWQ.js",
    "sha256": "3dcb1e0df45d9a17d04b2fb0688e7176cf8b52a845a4c0fc7342ef998c537e95"
  },
  {
    "path": "assets/workDiscussionPreview-C39H_AxM.js",
    "sha256": "6ce54641d10b79bdb53cd38667a917ab995a9eb6ce8e6120c3ffe859576b83bb"
  },
  {
    "path": "assets/workPlatePreview-D_9LGtrn.js",
    "sha256": "52315f546b47ecf77ac905d7967fa1ce79694c40c1e50d5060814742f9db23ce"
  },
  {
    "path": "assets/worksHeadingPreview-DlVS4Ka3.js",
    "sha256": "dc685d9719f70c99c2aa70f508832728df6b0015e8dfd3a8b100ecdc17da837d"
  },
  {
    "path": "brand/default-avatar.png",
    "sha256": "6bddad6ba68da94502dd0cfdcc14fa111d2a31357d10801ab8fb6804bf0967d1"
  },
  {
    "path": "cordova.js",
    "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
  },
  {
    "path": "cordova_plugins.js",
    "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
  },
  {
    "path": "favi1.png",
    "sha256": "f55aebd4985d6996aa0669ef70ea3100c399f53d3b203e470fa3b3617ce52ed8"
  },
  {
    "path": "fonts/archivo-latin-ext-k3kPo8UDI-1M0wlSV9XAw6lQkqWY8Q82sLyTOxK-vA.woff2",
    "sha256": "ff4f17d21930e36d6d93baba663e624cb767afc3feebf7adaebd82242638de05"
  },
  {
    "path": "fonts/archivo-latin-k3kPo8UDI-1M0wlSV9XAw6lQkqWY8Q82sLydOxI.woff2",
    "sha256": "8f704806dbedeaaeca334b11ec348bc3ac3a439d6431544b3afb54f534ee4967"
  },
  {
    "path": "fonts/cormorant-garamond-latin-co3ZmX5slCNuHLi8bLeY9MK7whWMhyjYrEtImSo.woff2",
    "sha256": "6f2f5c3b1abc3d0bb035a927f66a90ca873f94fc31c4966c8d024142c2036e55"
  },
  {
    "path": "fonts/cormorant-garamond-latin-co3bmX5slCNuHLi8bLeY9MK7whWMhyjYqXtK.woff2",
    "sha256": "d80df8ff5aecd299a61549f9e29ab1ed0b9b05f4ea71d50fe978e07d5240b235"
  },
  {
    "path": "fonts/cormorant-garamond-latin-ext-co3ZmX5slCNuHLi8bLeY9MK7whWMhyjYrEtGmSq17w.woff2",
    "sha256": "cd5bf126b2c84ab41b254a6a9a1ffb5c326a0f9f82c22fb4704daa31c9aaa415"
  },
  {
    "path": "fonts/cormorant-garamond-latin-ext-co3bmX5slCNuHLi8bLeY9MK7whWMhyjYp3tKgS4.woff2",
    "sha256": "cfa9a397d86f66c5c51775a2500a712d5f632a04f0c5eca6930dfaf612d4566d"
  },
  {
    "path": "fonts/courgette-latin-ext-wEO_EBrAnc9BLjLQAUk1WPoK7Es.woff2",
    "sha256": "a84585ac0d44e4360d098762f3de16e9aa2faa370741ac3a61d366f8e3742b05"
  },
  {
    "path": "fonts/courgette-latin-wEO_EBrAnc9BLjLQAUk1VvoK.woff2",
    "sha256": "405773c896e1955562d347744121c4bdfb078188d311b13fcb6471444d191400"
  },
  {
    "path": "fonts/delius-swash-caps-latin-oY1E8fPLr7v4JWCExZpWebxVKORpXUeaIGY.woff2",
    "sha256": "781420e7df26291f584fa1d2f2f51caf69f96f2af87cb3b4616022d621c34722"
  },
  {
    "path": "fonts/edu-au-vic-wa-nt-pre-latin-ext-f0Xp0fWk-t0rbG8Ycr-t55aG0elTWbFeXYwK3zFPJA.woff2",
    "sha256": "07b6bdeac36b7a56ead0670f931dc137766255f4e31eb2c31ecfb01941830ad1"
  },
  {
    "path": "fonts/edu-au-vic-wa-nt-pre-latin-f0Xp0fWk-t0rbG8Ycr-t55aG0elTWbFeXYwE3zE.woff2",
    "sha256": "1d6611dd2098babd1555667016171f22eaa72601eceb448f9e59293c05627a98"
  },
  {
    "path": "fonts/ibm-plex-mono-latin--F63fjptAgt5VM-kVkqdyU8n1i8q1w.woff2",
    "sha256": "08949f728dc52d528e69b1667d15c89a5686a4ee9a296ff90983985f99c380f7"
  },
  {
    "path": "fonts/ibm-plex-mono-latin--F6qfjptAgt5VM-kVkqdyU8n3twJwlBFgg.woff2",
    "sha256": "01d285447409c8a588692162439a038b8cbd7871309ee20267b0d2d91c6e8e22"
  },
  {
    "path": "fonts/ibm-plex-mono-latin--F6qfjptAgt5VM-kVkqdyU8n3vAOwlBFgg.woff2",
    "sha256": "0d1f0b8d0722224e32e9f28261bdc86c79115be73444ae5eceb73976a1bcdf83"
  },
  {
    "path": "fonts/ibm-plex-mono-latin-ext--F63fjptAgt5VM-kVkqdyU8n1iEq129k.woff2",
    "sha256": "6bc0f226a5b7884a8170e3f62c63d7675609d4631bdc5931b5cdab81821f00eb"
  },
  {
    "path": "fonts/ibm-plex-mono-latin-ext--F6qfjptAgt5VM-kVkqdyU8n3twJwl5FgtIU.woff2",
    "sha256": "6bb06407c97584b0867a959e05e8874693bfeb8c317de190811c51598f2d99ea"
  },
  {
    "path": "fonts/ibm-plex-mono-latin-ext--F6qfjptAgt5VM-kVkqdyU8n3vAOwl5FgtIU.woff2",
    "sha256": "32057cf50dd14bdb21a2c93766c4a2c43e4abe688ea3922df3203cac7751a98b"
  },
  {
    "path": "fonts/ibm-plex-sans-latin-ext-zYXzKVElMYYaJe8bpLHnCwDKr932-G7dytD-Dmu1syxQKYbABA.woff2",
    "sha256": "d160e20920ae4d6556518d352d3af27a74e9b0de3d8fe17b1c1044fc75aa2f81"
  },
  {
    "path": "fonts/ibm-plex-sans-latin-zYXzKVElMYYaJe8bpLHnCwDKr932-G7dytD-Dmu1syxeKYY.woff2",
    "sha256": "e2291e842cf5af167122a22881a740c7f2dda7716f1e8cd76680264f4a859470"
  },
  {
    "path": "fonts/inter-latin-UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2",
    "sha256": "3100e775e8616cd2611beecfa23a4263d7037586789b43f035236a2e6fbd4c62"
  },
  {
    "path": "fonts/inter-latin-ext-UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa25L7SUc.woff2",
    "sha256": "34b9c504cab7a73e37b746343a449132e56cf7b5481af2cb81dc74dcff25c956"
  },
  {
    "path": "fonts/jetbrains-mono-latin-ext-tDbv2o-flEEny0FZhsfKu5WU4zr3E_BX0PnT8RD8yKwBNntkaToggR7BYRbKPx7cwhsk.woff2",
    "sha256": "db5ff4db83e580426280e9337a58dc57d3a83784a1b03ad80914651594441d52"
  },
  {
    "path": "fonts/jetbrains-mono-latin-tDbv2o-flEEny0FZhsfKu5WU4zr3E_BX0PnT8RD8yKwBNntkaToggR7BYRbKPxDcwg.woff2",
    "sha256": "83c005d49d8a6a50474c73a5a36ac0468076e9c4a29da7bdb14995d80560a5be"
  },
  {
    "path": "fonts/licenses/archivo.OFL.txt",
    "sha256": "108b4e57c9c796d3d38d0428ca7ee39de47ad93187302718d9b2d8864b9b716b"
  },
  {
    "path": "fonts/licenses/cormorant-garamond.OFL.txt",
    "sha256": "60700d351cac4650c51f3f9db318d2a420f8b45052dba2715eb5fec41f0f6956"
  },
  {
    "path": "fonts/licenses/courgette.OFL.txt",
    "sha256": "0836fd874230b17f840efcf7d3bb529f5a7b5befbfeef94478519cfe2d8551c2"
  },
  {
    "path": "fonts/licenses/delius-swash-caps.OFL.txt",
    "sha256": "d8eb8611f8c98d20cbf18a28425652d6022dc2a5cca15026b920f1f2bc92a612"
  },
  {
    "path": "fonts/licenses/edu-au-vic-wa-nt-pre.OFL.txt",
    "sha256": "11a98fa66908aa244c7608443d945dd50e2821d879bb25b5897ffc8f94712688"
  },
  {
    "path": "fonts/licenses/ibm-plex-mono.OFL.txt",
    "sha256": "7e6b2818edbd8f6a01ae80641cc8f16a51080d08fb4e532be3a0b6f74adb07da"
  },
  {
    "path": "fonts/licenses/ibm-plex-sans.OFL.txt",
    "sha256": "7e6b2818edbd8f6a01ae80641cc8f16a51080d08fb4e532be3a0b6f74adb07da"
  },
  {
    "path": "fonts/licenses/inter.OFL.txt",
    "sha256": "5b9321a4298cfeb6b34354164a1c3afc3db114569984c502b9b35d988fd58c57"
  },
  {
    "path": "fonts/licenses/jetbrains-mono.OFL.txt",
    "sha256": "b2fe5e8987594e9ffd1d2ca52a2f5d73eb8335243893c5d6254b5ad69269591d"
  },
  {
    "path": "fonts/licenses/montserrat.OFL.txt",
    "sha256": "8b7141c03fa4f8d44e6345d5d4931709290f0f67875e452e95ac1fd3a027802e"
  },
  {
    "path": "fonts/licenses/newsreader.OFL.txt",
    "sha256": "fdfad38143ec470553cae82a1e45320bdd1b9ec70415d37bd0171051d8a4ded8"
  },
  {
    "path": "fonts/licenses/pacifico.OFL.txt",
    "sha256": "a47e5daeda73568969395c656823102678f2eefb0d7d7ecb47aac4cc17e42204"
  },
  {
    "path": "fonts/licenses/playwrite-is.OFL.txt",
    "sha256": "0370f5946020846b0ca65e44950d11411ea3bd3c4c0d755916470f9f96cd8cb8"
  },
  {
    "path": "fonts/licenses/sora.OFL.txt",
    "sha256": "ba0b9729c9428ba79a0459ab8ec575791b51509dbec213e383d0316d37fec299"
  },
  {
    "path": "fonts/licenses/space-grotesk.OFL.txt",
    "sha256": "564ce565c371c5e5bbf286006565a7c9aa55a9f56e7ca58d56e05d649dd61a72"
  },
  {
    "path": "fonts/licenses/space-mono.OFL.txt",
    "sha256": "8e4ee42b2553e1e01504e61cb0d46d148cd8c9e5eacaa3622a7df2d4f2955b9f"
  },
  {
    "path": "fonts/licenses/spectral.OFL.txt",
    "sha256": "501d6ceca8e552630fe3aa9442b9a818565680a1a2f79f3fb8c13d6f309a9e98"
  },
  {
    "path": "fonts/montserrat-latin-JTUQjIg1_i6t8kCHKm459WxRyS7m.woff2",
    "sha256": "0eb22e3d769a66a92dbd82e3aefa5740e5bc21afa4485f62f92b22656d49182a"
  },
  {
    "path": "fonts/montserrat-latin-JTUSjIg1_i6t8kCHKm459Wlhyw.woff2",
    "sha256": "06b16db7a969135d48d38c49183be7fb88d4452e2a3011957c7851941f4e4879"
  },
  {
    "path": "fonts/montserrat-latin-ext-JTUQjIg1_i6t8kCHKm459WxRxy7mw9c.woff2",
    "sha256": "9f7c3dc0c1fdbc8b09d53d1beb4aca048a5aff376ac5423878e03e83e89a7fe8"
  },
  {
    "path": "fonts/montserrat-latin-ext-JTUSjIg1_i6t8kCHKm459Wdhyzbi.woff2",
    "sha256": "54d9a78b7ff60b689ad9f3017ffac8547b5d871afec733f6c1c3ae36577ee504"
  },
  {
    "path": "fonts/newsreader-latin-cY9VfjOCX1hbuyalUrK49dLac06G1ZGsZBtoBAbNJYQ.woff2",
    "sha256": "62981321d9a3cc7a61a73792729043703fd6112da86e8ec848bb57f088578757"
  },
  {
    "path": "fonts/newsreader-latin-cY9XfjOCX1hbuyalUrK439vogqC9yFZCYg7oRZaLFYYzbA.woff2",
    "sha256": "48bc8861b9b2ca9300747cad4fd6a3b4ac3028d364df00bd1b72097baa75e509"
  },
  {
    "path": "fonts/newsreader-latin-ext-cY9VfjOCX1hbuyalUrK49dLac06G1ZGsZBtoBAbDJYQraA.woff2",
    "sha256": "ac6fa9ed533278f4c8fd3ae44a1fc78c7df736040237ab86fc1160d020af0af2"
  },
  {
    "path": "fonts/newsreader-latin-ext-cY9XfjOCX1hbuyalUrK439vogqC9yFZCYg7oRZaLFYgzbBZD.woff2",
    "sha256": "d8c263970d52e0b94b3d5d4250d5962fe39f8f3b6fa9ad13b406d73ff3f4b036"
  },
  {
    "path": "fonts/pacifico-latin-FwZY7-Qmy14u9lezJ-6H6Mk.woff2",
    "sha256": "99ec044ad9040a708e38f90ebd5984ca03fc46afeee26d5c77c4769c66ed89e2"
  },
  {
    "path": "fonts/pacifico-latin-ext-FwZY7-Qmy14u9lezJ-6J6MmTpA.woff2",
    "sha256": "0e2fe23a0a87bf572e6463b29ea7782e1898d87d6399698ad9fb40b676e13758"
  },
  {
    "path": "fonts/playwrite-is-fallback-JTUQjI4o_SGg9lecLGptrD1hyw.woff2",
    "sha256": "6ca245c3989f1f3dd08e2937727c0a4722e74b1d32869151a3241a32e11f0f05"
  },
  {
    "path": "fonts/rora-fonts.css",
    "sha256": "86c2d9846914a122102eaabcaf03216e4a0ba8d9f121f43390e491e673ea7a2b"
  },
  {
    "path": "fonts/sora-latin-ext-xMQ9uFFYT72X5wkB_18qmnndmSdSnh2BAfO5mnuyOo1lfiQwWa-xsaQ.woff2",
    "sha256": "08e1ba85bcb55277782f56766af09467dfe18cbeea49704203100c5797ac4cc5"
  },
  {
    "path": "fonts/sora-latin-xMQ9uFFYT72X5wkB_18qmnndmSdSnh2BAfO5mnuyOo1lfiQwV6-x.woff2",
    "sha256": "811e11966d29f3a01fcb19b087b61ac067d380665a55aebb7fcdf2cda95e4a93"
  },
  {
    "path": "fonts/space-grotesk-latin-V8mDoQDjQSkFtoMM3T6r8E7mPbF4Cw.woff2",
    "sha256": "0640890476fc1198ab4de571fb658de443c4d85b66466ec09534a8737ab1ce9d"
  },
  {
    "path": "fonts/space-grotesk-latin-ext-V8mDoQDjQSkFtoMM3T6r8E7mPb94C-s0.woff2",
    "sha256": "952dddb45d2f96f71cbf3b7f510b24379afc3c89ea02fcf89d377b45d62c0166"
  },
  {
    "path": "fonts/space-mono-latin-ext-i7dMIFZifjKcF5UAWdDRaPpZUFuaHjyV.woff2",
    "sha256": "52edd9a8959ec3e68d618e2a4757182c0e61bfeea61679850cad8744a68cadf3"
  },
  {
    "path": "fonts/space-mono-latin-ext-i7dPIFZifjKcF5UAWdDRYE98RWq7.woff2",
    "sha256": "44ad50c760fa8f5b62da3d489edb40adebabaf97988b9b0adbbc3f0be859050a"
  },
  {
    "path": "fonts/space-mono-latin-i7dMIFZifjKcF5UAWdDRaPpZUFWaHg.woff2",
    "sha256": "2d46bd159b53f55c41167a4f1540a074649464194fd1e416f5b4694a6c0f282c"
  },
  {
    "path": "fonts/space-mono-latin-i7dPIFZifjKcF5UAWdDRYEF8RQ.woff2",
    "sha256": "fb4a81a2d0a893e5c38c394a7e716a1cef0b24610a0af49c96f6d529bd66bf2b"
  },
  {
    "path": "fonts/spectral-latin-ext-rnCr-xNNww_2s0amA9M3knj-SA.woff2",
    "sha256": "fc4b2566ccd9714a72c2137f822311cb0131296c83c8ee93848ae6f887969e85"
  },
  {
    "path": "fonts/spectral-latin-ext-rnCs-xNNww_2s0amA9uSsG3PafadWQ.woff2",
    "sha256": "1760bea6409f3d1a95f6c68fc3cacabc61f327753870556c826371011d998b15"
  },
  {
    "path": "fonts/spectral-latin-ext-rnCs-xNNww_2s0amA9vKsW3PafadWQ.woff2",
    "sha256": "747fb031bc07d1d88891efbab9d64ec5106407499fe8eb227c9bc47b3e5f77cd"
  },
  {
    "path": "fonts/spectral-latin-ext-rnCt-xNNww_2s0amA9M8onTmTMuk.woff2",
    "sha256": "f554218b51a0eadc0709d6027e684ad9b5b21ddc4f3dfd4ba171ba2b41b0c99f"
  },
  {
    "path": "fonts/spectral-latin-ext-rnCu-xNNww_2s0amA9M8qtHEWfqFXUIJ.woff2",
    "sha256": "594e939d7fa93c67ef7be055df03a141e917f2ff816a0c91a48d68dd78edfa15"
  },
  {
    "path": "fonts/spectral-latin-rnCr-xNNww_2s0amA9M5kng.woff2",
    "sha256": "cf8daee3b83c1e662196c6e34e444bc41344d54bfeb4fb5351e197de6ce94539"
  },
  {
    "path": "fonts/spectral-latin-rnCs-xNNww_2s0amA9uSsG3BafY.woff2",
    "sha256": "3ff652c63672dac64699f04465d7e679045d8cdddfb2a2a1a8762d28866e2891"
  },
  {
    "path": "fonts/spectral-latin-rnCs-xNNww_2s0amA9vKsW3BafY.woff2",
    "sha256": "2b70215ed40f2c73bbc7bb53cff9c8975a244c8462569e60989c77b8c5a87a00"
  },
  {
    "path": "fonts/spectral-latin-rnCt-xNNww_2s0amA9M8onrmTA.woff2",
    "sha256": "db397149a9f73fd6a41dd2fdf3314cf8a9daf0485134465cc268cac578766b71"
  },
  {
    "path": "fonts/spectral-latin-rnCu-xNNww_2s0amA9M8qtHEWfSFXQ.woff2",
    "sha256": "b1dc3c4e4bebc0768c8bc9b4662ea2ad7f9fb2b19f98b3b023cf2fbb6e8e362e"
  },
  {
    "path": "index.html",
    "sha256": "936fd67dc40b158aab251aa5c41e1763eac12a8938a0b2b37e065b821b1bb017"
  },
  {
    "path": "licenses/react-bits.txt",
    "sha256": "f4c33af6739191537738662d223b68d77bc226f4b57ea883e16481d8cc5c73c9"
  },
  {
    "path": "media-unavailable.svg",
    "sha256": "fd68af28ed6c056db0ccc52b2467c210a05d57f00eb1bee7f8da3b350409903a"
  },
  {
    "path": "rora-i.png",
    "sha256": "0af815eeb89a05c1fb019cd2e710a64bec5fa3172314c1261f6da442635e9703"
  },
  {
    "path": "rora-iconn.png",
    "sha256": "7ca3447321ea2e75ffdfd5ff5f69aa078b28fc4d2242a1c8fd234f4b01a88f1e"
  },
  {
    "path": "vite.svg",
    "sha256": "4a748afd443918bb16591c834c401dae33e87861ab5dbad0811c3a3b4a9214fb"
  }
];
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
const actual=[]; const mismatches=[];
for (const item of expected) {
 const response=await fetch(new URL('/'+item.path,location.origin),{cache:'no-store'});
 const digest=await hash(await response.arrayBuffer());
 actual.push(digest+'  '+item.path+'\n');
 if (!response.ok||digest!==item.sha256) mismatches.push({path:item.path,status:response.status,sha256:digest});
}
return {at:new Date().toISOString(),origin:location.origin,entry:[...document.scripts].map(s=>s.src).filter(Boolean),files:actual.length,manifestSha256:await hash(new TextEncoder().encode(actual.join(''))),mismatches};

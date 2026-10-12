// Local installed-bundle verification only: reads bundled files, no API, storage writes or navigation.
const expected = [
  {
    "path": "assets/1-C5gXzlRd.png",
    "sha256": "50e00a1fbfb81bf032f85692d1788bd3e55e633cbc08c1f0710c9b6186937e1f"
  },
  {
    "path": "assets/DesignStudioRuntime-CZNKYtvZ.js",
    "sha256": "dc0b82a4df12c58dc0bf330969c2d10de4dbd782347cba1722622be8c4f04c98"
  },
  {
    "path": "assets/DesignStudioRuntime-s-_s0vOR.css",
    "sha256": "e90d8a949c9defa6ff5c0683b6ed457c8b573a93d1557df7f2d2411479774c5d"
  },
  {
    "path": "assets/DraftPreviewRoute-BEw5GBNL.js",
    "sha256": "9dd3e0727219abb07217c70f2c7a7018b1698ac1cbe72becd4cb18a12ae497ea"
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
    "path": "assets/artistPreview-DHLDDhQr.js",
    "sha256": "e690d447e723836cdb02cc46bcf29fd6ef48f5f99e4fd906aa08f6b593471b6c"
  },
  {
    "path": "assets/boolean.toggle.v1-B8T1xptu.js",
    "sha256": "bceaff46f26688fb4b6cfe2b6ce7f738df452c24d4c725d4e4faa7d97db5822e"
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
    "path": "assets/channelHubPreviewPrimitives-BrkVdW37.js",
    "sha256": "e21d854ddfd091d19c856da96f87eea4eb56bef3429b0d86a418de0c8cd856cb"
  },
  {
    "path": "assets/channelNodePreview-DslaCuaE.js",
    "sha256": "9bbd38b810603c20f1f355bd41e4859807e1f67270e4e2e3263981c1265cbcc7"
  },
  {
    "path": "assets/color.palette.v1-BJx0CKqG.js",
    "sha256": "9a451ac2b08eaa3b735fe0d69e791130bea9a446bb0ad12db938b03b48e94b4f"
  },
  {
    "path": "assets/color.solid.v1-DF2C7_C6.js",
    "sha256": "cf9e3df64db921e53e94762fe877480758f3c81d6c144a9ea92ca21f72e3be21"
  },
  {
    "path": "assets/colorControls-Cn_n6H0q.js",
    "sha256": "7905b843b84a1059c68fd4f578238a0cf6c7be2eecab5d5d8966c75721db55a5"
  },
  {
    "path": "assets/composerPreview-BAlqfmNG.js",
    "sha256": "d5f6b9fac51a283b6a74f6ff1728e9da298c16c42a0e9fe6b09df07f86567f78"
  },
  {
    "path": "assets/composerPreview-CxEmCfxX.js",
    "sha256": "edb2cfad836153c5b6b26eba9d23007940fd77aea205836f5d9ec7aec7575870"
  },
  {
    "path": "assets/compositionPreview-B1CUklVy.js",
    "sha256": "9aa0d43fa68c45f06cf47d4c3e057cb4dc8253e97328ed390100bb9a66e944f0"
  },
  {
    "path": "assets/compositionPreview-BLR_0JdZ.js",
    "sha256": "94257a403e7045f091ae1576263dba10eb38ecc45ff1c9dfae337a5391069ccf"
  },
  {
    "path": "assets/compositionSurfacePreview-B0mUn97l.js",
    "sha256": "d31df7152546e356f42516fd6a5648217ab99d23dcf4931db3ec6becb424a539"
  },
  {
    "path": "assets/contextPanePreview-DAfQg0wm.js",
    "sha256": "ca779b647faed9844bb8a374cdbdcc365b8f068d713827f5de1e156d18111767"
  },
  {
    "path": "assets/controlPrimitives-Cy-UHItz.js",
    "sha256": "9f99ce57ff5c98a107af1bbcb178462ae9d32f568e87283f4497dc57779682ea"
  },
  {
    "path": "assets/domainMastPreview-Cd3Rqgve.js",
    "sha256": "e7e4c124faea1801424dbbbc1323a0aeb0aa64507923d80a169122cfc7396566"
  },
  {
    "path": "assets/enum.segmented.v1-B9eqgX7a.js",
    "sha256": "5bb0c534675a3f3ca3dd4c910e59d24460bce2660035c55ff070904721546587"
  },
  {
    "path": "assets/enum.select.v1-DEcTt1PF.js",
    "sha256": "226304dbb861fce2f89d52eee52a12e09520662f6cdfda1e0a5a4bf867d88bc7"
  },
  {
    "path": "assets/enumControls-yot04TW3.js",
    "sha256": "eb2430c42ae951e6c60d79b23e9ea9b6d81fee9fd1084def3822434f654c8a5c"
  },
  {
    "path": "assets/featuringHeadingPreview-Dp6qrX8E.js",
    "sha256": "bb24c658f37854753f23e5a28c15e0648392e9f388078bc17a7817c37a4ca730"
  },
  {
    "path": "assets/feed-msBbOH2-.png",
    "sha256": "273c9601e81c3855c198fc0032fa88c3e20b250d2e4daff21a2aebcf08cc5cc9"
  },
  {
    "path": "assets/floorPreview-BGZv6hYb.js",
    "sha256": "d27b83962c6e9b179f92b0b746e8ab9c72a931d6167fbcbf58b435993109c739"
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
    "path": "assets/homeRailPreview-BYePAS1Z.js",
    "sha256": "cff5786eb421f902395ddf1e60c508101035e0ecce28de70e4ce4d3d82ee09ba"
  },
  {
    "path": "assets/index-CYrF-Hds.css",
    "sha256": "0e01ec694543b728bbbb605f6ade9e3f2e1342239bb7f2162e7aa6b266aa387e"
  },
  {
    "path": "assets/index-D-ENN-nJ.js",
    "sha256": "7313ab3321c8f1936dc52e03d1b7cbe21157928ac074f6a8e567ccece50c5ae3"
  },
  {
    "path": "assets/inherit.reset.v1-DsxXADiu.js",
    "sha256": "5ab7f8b6b648d446946b333c5e53dc25a0e563d8eaaee97a6b2eaa65c20197f1"
  },
  {
    "path": "assets/length.range.v1-DilBEhsx.js",
    "sha256": "ded68e40e0d030fca9702c83c49def48709edbe6f524ce27024e2d587164e9dd"
  },
  {
    "path": "assets/messages-pOMm6UA2.png",
    "sha256": "575b2a074942c4d6d83d20c042e34b0c7dddd2144568edb944eba001ed61de9b"
  },
  {
    "path": "assets/number.range.v1-DWyl0_xO.js",
    "sha256": "95e7967cfbc07be29b0edf71cda2f31ef61106be6744c15f2a497f6e9c76be2e"
  },
  {
    "path": "assets/overview-BaVPC4ei.png",
    "sha256": "d02fdfebbd5363030522b071838ac5e18deb5cb388203fbca09f97df693d15b3"
  },
  {
    "path": "assets/paint.surface.v1-CNMWmswr.js",
    "sha256": "908f30377235786b04f3340276f214f89e5100dc29ac4eb35aa128c507642cfb"
  },
  {
    "path": "assets/profile-D4f79lfP.png",
    "sha256": "098ab5054f6655b47e07e0626ffb54242fc0c919fe652fa99584eee2c06a55ec"
  },
  {
    "path": "assets/profileOverlayPreview-S5SKEHp1.js",
    "sha256": "f1a4c16eb8861c25a0632e8f7099798b935d1ba9c535d7f42543fe8c6cc7a6e5"
  },
  {
    "path": "assets/radius.range.v1-B8uajeVe.js",
    "sha256": "f397744bef00005c2fb7ddb1cf3f766a400b24ec1dc70fff8bd1d533770a9435"
  },
  {
    "path": "assets/railSectionsPreview-AazBePX_.js",
    "sha256": "42e390606eddc310753c02264ab294ee9497ba62fedb319fc1fcf0f0ace974ef"
  },
  {
    "path": "assets/rangeControls-Di1Xv5yE.js",
    "sha256": "142b8701d089ad237829d8daed1896d6b36c0920b70bbfb9528d7c09f3fec612"
  },
  {
    "path": "assets/readerCompositionPreview-uY9swIKA.js",
    "sha256": "2e6309338e7033023d09e23f77428a8942f693549ff7124dd7f2e81ffffc4cf1"
  },
  {
    "path": "assets/readerCuratorPreview-C4IVL_CX.js",
    "sha256": "35b65ccb1504b54120fb5cc398eea08598124e6118ac3ca4a5a90a6b48ccb4c4"
  },
  {
    "path": "assets/readerDiscussionPreview-Cobk2GJq.js",
    "sha256": "ac3b8454036b3f991d5033b95cae966e21b4810a8b4b7984b86df72ceac1caeb"
  },
  {
    "path": "assets/readerFeaturedPreview-CVGYP2qW.js",
    "sha256": "2f26a3489f4b3f1b0985a57b0f764df44f543470d8c1f25993aa2b3ba56c3507"
  },
  {
    "path": "assets/readerIdentityPreview-BBfWZDlY.js",
    "sha256": "b85d8320e53634ede1948eb6c7b3d75a82a5dca940a1027a9d4bdb1178d6f096"
  },
  {
    "path": "assets/readerMastPreview-3DgUoqMw.js",
    "sha256": "c8c7be5421e9ffd5955d75e7b7d957a2e4e8e65b8d5ad7dae43abc139936ae45"
  },
  {
    "path": "assets/readerPreviewPrimitives--V6QW4uR.js",
    "sha256": "edda13f0d6094261f6db31ce8e1257105cf073f458f45a675a314040df703194"
  },
  {
    "path": "assets/readerShellPreview-Cbp0vpiM.js",
    "sha256": "028e5213ad07f4dc9fdf09a28155b2302c0154334011368fdce2defc1d0eda3d"
  },
  {
    "path": "assets/readerTopicRailPreview-CrhcNxtS.js",
    "sha256": "e1a3c4e361e40e553dc5a5d33f7d4125ac7c4993795b95abe4c710c80e72da18"
  },
  {
    "path": "assets/readerWorksPreview-NKpXfExo.js",
    "sha256": "71f2cbe152194184578d4fd4a7768d2c2614db0785e4541aafb7e27584e91550"
  },
  {
    "path": "assets/resource.image.v1-Dy0Bqo9x.js",
    "sha256": "030c2cc9e611d1711ccbe390baf730d7a806e4245814f407c77f0211d06219b8"
  },
  {
    "path": "assets/seriesPreview-JYputSeC.js",
    "sha256": "92a24a307ab0c9fe9b468062d32d2a6306048e71d82b29cfaf149367f16416e7"
  },
  {
    "path": "assets/shadow.preset.v1-BuKx8Qmo.js",
    "sha256": "6d84d839ea82f95337f2e8dff783920e21e0cc2313a2a48c0871b2a0837bf5e3"
  },
  {
    "path": "assets/showcasePreviewPrimitives-PrA7cILn.js",
    "sha256": "219898fd3f3333a6633a9640b841db458136d758230a8671c04472a31237ffa8"
  },
  {
    "path": "assets/showcaseShellPreview-CYA7PgQK.js",
    "sha256": "1d69ab710c7127e7f8c47a5ea18da1a40116c6f4505232f552c8167616c47c63"
  },
  {
    "path": "assets/spacing.range.v1-CKga99_t.js",
    "sha256": "2d99af74e4e9ec08716a1cd0b527bb5159b63dad576359077b85c3a3be6decf6"
  },
  {
    "path": "assets/stagePreview-DYNeF6Vp.js",
    "sha256": "44b4e1a33a5d980feb85d9b86e2b6c0e5452d117631ba8dac830528fed8b8441"
  },
  {
    "path": "assets/star-Dh0mySMb.png",
    "sha256": "953a3a2499a016738df359f61f90e8c02fe8aee5a57076d52c0321b26cc337b3"
  },
  {
    "path": "assets/studioMaterialsPreview-DHobCFZe.js",
    "sha256": "8f1d28616eec3024800ba37101b77ea4cb682bbb9dc396741a5304d9766b2efe"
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
    "path": "assets/verseIdentityPreview-CCu9eLh3.js",
    "sha256": "8665fa5557de0351bd11b4dc9be8d7d0bdffc18fac985942a0b196c3be059a9e"
  },
  {
    "path": "assets/verseShellPreview-CDb_EEpI.js",
    "sha256": "b48b0d6fea1d1f565ee7e7c20929886b3e96a34fc7b83a54115f9c6f8200ee95"
  },
  {
    "path": "assets/verses-6fkRDvQJ.png",
    "sha256": "fac3b54ec86d74c68553011acf0107ec91c581f77127292b3c8a30f63b836da8"
  },
  {
    "path": "assets/wallCanvasPreview-DcEviW-A.js",
    "sha256": "e4b3ce6e13fb1fe52e4d6c4a134f8e4e3fb8729f85410a3c5babc31fa934a478"
  },
  {
    "path": "assets/workDetailStoryPreview-Bw0QeRvy.js",
    "sha256": "8a4017b4dfccf7d321a1db67ff535a7c58b40a7ff8f78ea19ff6137971e9bd57"
  },
  {
    "path": "assets/workDiscussionPreview-B6Xr2K7h.js",
    "sha256": "611b5b1ad9d467114e53131ac7bcd58ed8b509bfadf84b12cf9e4092b5e230f5"
  },
  {
    "path": "assets/workPlatePreview-CScaD3_F.js",
    "sha256": "9d87b6209a2972f8b0327b996de1853dec698004787e86a78baaa2cdd03a1427"
  },
  {
    "path": "assets/worksHeadingPreview-B2g4ffwA.js",
    "sha256": "01fa11767b930273c5d7533febe996a69119dd3ea2f8019ff127dc0bb62dfdf3"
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
    "sha256": "c1190d0c3f90a3b91503861861f7d178b5ea7efbdab264070d98a3cdb85d9981"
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
